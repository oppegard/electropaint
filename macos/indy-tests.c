#include "EPIndy.h"
#include <assert.h>
#include <math.h>
#include <stdio.h>
#include <string.h>

static void checkCorner(EPVertex v, double x, double y) {
    assert(fabs(v.position[0] / v.position[3] - x) < 1e-5);
    assert(fabs(v.position[1] / v.position[3] - y) < 1e-5);
    assert(v.position[2] > 0 && v.position[2] < v.position[3]);
}

static void checkReplay(void) {
    FILE *csv = fopen("tests/fixtures/indy.csv", "r");
    assert(csv);
    EPIndy *show = NULL;
    unsigned seed, lastSeed = 0, step, age, next = 0, rows = 0;
    double x, y, x2, y2;
    int rgb[3], outline;
    while (fscanf(csv, "%u,%u,%u,%lf,%lf,%lf,%lf,%d,%d,%d,%d", &seed, &step,
                  &age, &x, &y, &x2, &y2, rgb, rgb+1, rgb+2, &outline) == 11) {
        if (!show || seed != lastSeed) {
            ep_indy_destroy(show);
            show = ep_indy_create(seed);
            lastSeed = seed;
            next = 0;
        }
        while (next <= step) { ep_indy_step(show); ++next; }
        const EPFrame *frame = ep_indy_render(show, 888, 720, 1);
        unsigned count = 0;
        for (unsigned i = 0; i < frame->batchCount; ++i) {
            EPBatch batch = frame->batches[i];
            if (batch.lines || count++ != age) continue;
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
        assert(count == (step < 40 ? step + 1 : 40));
    }
    assert(feof(csv) && rows == 34 && next == 17517);
    fclose(csv);
    ep_indy_destroy(show);
}

int main(void) {
    checkReplay();
    EPIndy *a = ep_indy_create(0), *b = ep_indy_create(0);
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
