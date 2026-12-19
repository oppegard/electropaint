#include "EPPreviewOptions.h"
#include <assert.h>
#include <math.h>
#include <stdio.h>
#include <string.h>

static void checkCorner(EPVertex v, double x, double y) {
    assert(fabs(v.position[0] / v.position[3] - x) < 1e-5);
    assert(fabs(v.position[1] / v.position[3] - y) < 1e-5);
    assert(v.position[2] > 0 && v.position[2] < v.position[3]);
}

static void checkReplay(const char *path, EPStrands strands, unsigned expectedRows, unsigned steps) {
    FILE *csv = fopen(path, "r");
    assert(csv);
    EPIndy *show = NULL;
    unsigned seed, lastSeed = 0, step, index, next = 0, rows = 0;
    double x, y, x2, y2;
    int rgb[3], outline;
    while (fscanf(csv, "%u,%u,%u,%lf,%lf,%lf,%lf,%d,%d,%d,%d", &seed, &step,
                  &index, &x, &y, &x2, &y2, rgb, rgb+1, rgb+2, &outline) == 11) {
        if (!show || seed != lastSeed) {
            ep_indy_destroy(show);
            show = ep_indy_create((EPIndyOptions){seed, strands});
            lastSeed = seed;
            next = 0;
        }
        while (next <= step) { ep_indy_step(show); ++next; }
        const EPFrame *frame = ep_indy_render(show, 888, 720, 1);
        unsigned count = 0;
        for (unsigned i = 0; i < frame->batchCount; ++i) {
            EPBatch batch = frame->batches[i];
            if (batch.lines || count++ != index) continue;
            const EPVertex *v = &frame->vertices[batch.first];
            checkCorner(v[0], x, y);
            checkCorner(v[2], x2, y2);
            assert((i+1 < frame->batchCount && frame->batches[i+1].lines) == outline);
            for (int c = 0; c < 3; ++c) {
                assert(lround(v->color[c]*255) == rgb[c]);
                if (outline) assert(v[6].color[c] == 1 - v->color[c]);
            }
            ++rows;
        }
        assert(count == strands * (step < 40 ? step + 1 : 40));
    }
    assert(feof(csv) && rows == expectedRows && next == steps);
    fclose(csv);
    ep_indy_destroy(show);
}

static void checkPreviewOptions(void) {
    EPIndyOptions options;
    const char *args[] = {"Electropaint", "-q", "--seed", "747693121"};
    assert(ep_preview_options(1, args, NULL, 42, &options));
    assert(options.strands == EPSingle && options.seed == 42);
    assert(ep_preview_options(2, args, "0", 42, &options));
    assert(options.strands == EPQuad && options.seed == 0);
    assert(!ep_preview_options(3, args, NULL, 42, &options));
    assert(ep_preview_options(4, args, "1", 42, &options));
    assert(options.strands == EPQuad && options.seed == 747693121);
    const char *seed[] = {"Electropaint", "--seed", "4294967295", "-q"};
    assert(ep_preview_options(4, seed, NULL, 42, &options));
    assert(options.strands == EPQuad && options.seed == UINT32_MAX);
    const char *bad[] = {"", "1.5", "-1", "+3", "42abc", " 2", "4294967296", "99999999999999999999"};
    for (unsigned i = 0; i < sizeof bad / sizeof *bad; ++i) {
        seed[2] = bad[i];
        assert(!ep_preview_options(3, seed, NULL, 42, &options));
    }
}

static void checkQuarterStep(uint32_t seed, int steps, const float expected[3]) {
    EPIndy *show = ep_indy_create((EPIndyOptions){seed, EPSingle});
    for (int i = 0; i < steps; ++i) ep_indy_step(show);
    const float *color = ep_indy_render(show, 888, 720, .25f)->vertices[0].color;
    for (int c = 0; c < 3; ++c) assert(fabsf(color[c] - expected[c]) < .00002f);
    ep_indy_destroy(show);
}

int main(void) {
    checkQuarterStep(1263906658, 94, (float[]){0, .80245686f, .07861951f});
    checkQuarterStep(683290895, 1446, (float[]){.95106167f, .83993644f, 1});
    assert(!ep_indy_create((EPIndyOptions){.seed = 1, .strands = 8}));
    checkPreviewOptions();
    checkReplay("tests/fixtures/indy.csv", EPSingle, 34, 17517);
    checkReplay("tests/fixtures/indy-quad.csv", EPQuad, 8, 355);
    EPIndy *a = ep_indy_create((EPIndyOptions){0, EPSingle}), *b = ep_indy_create((EPIndyOptions){0, EPSingle});
    ep_indy_step(a);
    for (int i = 0; i < 512; ++i) {
        ep_indy_step(b);
        const EPFrame *prior = ep_indy_render(b, 888, 720, 1);
        ep_indy_step(a);
        const EPFrame *start = ep_indy_render(a, 888, 720, 0);
        assert(start->vertexCount == prior->vertexCount);
        assert(!memcmp(start->vertices, prior->vertices, start->vertexCount * sizeof(EPVertex)));
        const EPFrame *mid = ep_indy_render(a, 888, 720, .5f);
        assert(memcmp(mid->vertices, prior->vertices, sizeof(EPVertex)));
        float x = mid->vertices[0].position[0];
        assert(ep_indy_render(a, 1776, 720, .5f)->vertices[0].position[0] == x / 2);
    }
    ep_indy_destroy(a);
    ep_indy_destroy(b);
    puts("Passed IRIS GL replays, interpolation, resizing and independent views.");
}
