// David Tristram's IRIS GL mello, reconstructed from Michael Stromberg's
// IRIX 5.3 traces and the Indy capture. See docs/irix-timing.md.
#include "EPIndy.h"
#include <math.h>
#include <stdbool.h>
#include <stdlib.h>

#pragma STDC FP_CONTRACT OFF

enum { Outline, Twist, Wheel, Spin, Flip, Arm, Wrist, Hue, Light, ControlCount };
enum { History = 128, Trail = 40 };

typedef struct {
    float low, high, duration, value, target, delta;
    bool moving;
} Control;
typedef struct { double deadline; bool nextFast; } Phase;
typedef struct {
    double arm, wrist, spin, flip, twist, wheel, hue, light;
    bool outline;
} Pose;

_Static_assert(Trail * EPQuad * 14 * sizeof(EPVertex) <= sizeof(((EPFrame *)0)->vertices) &&
               Trail * EPQuad * 2 * sizeof(EPBatch) <= sizeof(((EPFrame *)0)->batches),
               "Four outlined strands must fit in EPFrame");

struct EPIndy {
    EPStrands strands;
    uint64_t random, steps;
    Control controls[ControlCount];
    Phase flipPhase, spinPhase;
    float spin, flip, wheel;
    Pose poses[History];
    EPFrame frame;
};

EPIndy *ep_indy_create(EPIndyOptions options) {
    if (options.strands != EPSingle && options.strands != EPQuad) return NULL;
    EPIndy *show = calloc(1, sizeof *show);
    if (!show) return NULL;
    show->strands = options.strands;
    show->random = ((uint64_t)options.seed << 16) | 0x330e;
    show->flipPhase.deadline = show->spinPhase.deadline = 1;
    Control *c = show->controls;
    c[Outline] = (Control){.2f, 1, 5000, 1};
    c[Twist] = (Control){-200, 200, 2250, 60};
    c[Wheel] = (Control){-.137f, .137f, 120};
    c[Spin] = (Control){-.23f, .23f, 100};
    c[Flip] = (Control){-2, 2, 50};
    c[Arm] = (Control){-2, 2, 90};
    c[Wrist] = (Control){-1.5f, 1.5f, 160};
    c[Hue] = (Control){.544053f, 1.295f, 60, 1.01f};
    c[Light] = (Control){0, 1, 80, .5f};
    return show;
}

void ep_indy_destroy(EPIndy *show) { free(show); }

static double uniform(EPIndy *show) {
    show->random = (show->random * 0x5deece66dULL + 11) & 0xffffffffffffULL;
    return show->random * 0x1p-48;
}

static float delay(EPIndy *show) {
    return expm1(uniform(show)) / expm1(1.);
}

static void changePhase(EPIndy *show, Phase *phase, int id) {
    Control *c = &show->controls[id];
    while (phase->deadline < show->steps + 2.5) {
        bool fast = phase->nextFast;
        phase->nextFast = !fast;
        c->high = id == Flip ? (fast ? 10 : 2) : (fast ? 5.23f : .23f);
        c->low = -c->high;
        c->duration = id == Flip ? 50 : (fast ? 40 : 100);
        int length = id == Flip ? (fast ? 220 : 1200) : (fast ? 200 : 1000);
        double next = phase->deadline + 2. * delay(show) * length;
        phase->deadline = next < 0x1p24 ? (float)next : next;
    }
}

static void advance(EPIndy *show, Control *c) {
    if (!c->moving) {
        float u = uniform(show);
        c->target = c->high * u + (1. - u) * c->low;
        // The original duration expression draws twice unless clamped.
        double span = 2. * c->duration;
        double duration = span * delay(show) < 1 ? 1 : span * delay(show);
        c->delta = (c->target - c->value) / duration;
        c->moving = true;
    }
    c->value += c->delta;
    if (c->delta > 0 ? c->value > c->target : c->value < c->target) {
        c->value = c->target;
        c->moving = false;
    }
}

static double angle(double value) { return trunc(value * 10) / 10; }

void ep_indy_step(EPIndy *show) {
    Control *c = show->controls;
    Pose pose = {
        .arm = c[Arm].value, .wrist = c[Wrist].value, .twist = angle(c[Twist].value),
        .hue = c[Hue].value, .light = c[Light].value,
    };
    float spin = show->spin, flip = show->flip;
    // Queue order and single-precision assignments determine all later targets.
    changePhase(show, &show->flipPhase, Flip);
    changePhase(show, &show->spinPhase, Spin);
    for (int i = 0; i < ControlCount; ++i) advance(show, &c[i]);
    show->wheel = fmodf(show->wheel - c[Wheel].value, 360);
    show->spin = fmodf(spin + c[Spin].value, 360);
    show->flip = fmodf(flip + c[Flip].value, 360);
    // IRIS GL draws the preceding sample with the new wheel and outline.
    pose.wheel = angle(show->wheel);
    pose.outline = c[Outline].value > .5f;
    pose.spin = angle(show->spin - spin > 180 ? spin + 360 : spin);
    pose.flip = angle(show->flip - flip > 180 ? flip + 360 : flip);
    show->poses[show->steps % History] = pose;
    ++show->steps;
}

static double blend(double a, double b, double t) { return a + (b - a) * t; }
static double rotate(double a, double b, double t) {
    return a + remainder(b - a, 360) * t;
}
static double foldTwixt(double a, double b, double t) {
    if (b - a > .5) return b * t + (a + 1) * (1 - t);
    if (b - a < -.5) return (b + 1) * t + a * (1 - t);
    return blend(a, b, t);
}

static Pose sample(const EPIndy *show, unsigned age, double t) {
    uint64_t i = show->steps - age - 1;
    Pose b = show->poses[i % History];
    if (!i || t >= 1) return b;
    Pose a = show->poses[(i - 1) % History];
    if (t == 0) return a;
    return (Pose){
        blend(a.arm, b.arm, t), blend(a.wrist, b.wrist, t),
        rotate(a.spin, b.spin, t), rotate(a.flip, b.flip, t),
        blend(a.twist, b.twist, t), rotate(a.wheel, b.wheel, t),
        foldTwixt(fmod(a.hue, 1), fmod(b.hue, 1), t), foldTwixt(a.light, b.light, t), a.outline
    };
}

static float channel(double hue, double light) {
    double chroma = 1 - fabs(2 * light - 1);
    double ramp = fmin(1, fmax(0, fabs(fmod(hue, 6) - 3) - 1));
    return light + chroma * (ramp - .5);
}

static void drawSquare(EPFrame *frame, Pose p, unsigned copy, double turn, double z,
                       double sw, double cw, double aspect, double radius) {
    const double focal = 1 / tan(M_PI / 12);
    double spin = p.spin * M_PI / 180, flip = p.flip * M_PI / 180;
    double ct = cos(turn * M_PI / 180), st = sin(turn * M_PI / 180);
    // IRIS GL reflects each square in strand coordinates, before the chain twist.
    double sx = copy & 2 ? -1 : 1, sy = copy & 1 ? -1 : 1;
    double s = sin(spin), c = cos(spin);
    float r = channel(p.hue * 6, p.light), g = channel(p.hue * 6 + 4, p.light);
    float b = channel(p.hue * 6 + 2, p.light);
    EPVertex corners[4];
    for (int i = 0; i < 4; ++i) {
        double w = p.wrist + (i == 1 || i == 2 ? radius : -radius);
        double u = w * cos(flip), v = p.arm + (i >= 2 ? radius : -radius);
        double localX = sx * (u * c - v * s), localY = sy * (v * c + u * s);
        double x = localX * ct - localY * st, y = localY * ct + localX * st;
        double q = z - w * sin(flip);
        double depth = 10 - y * sw - q * cw;
        corners[i] = (EPVertex){
            {x * focal / aspect, (y * cw - q * sw) * focal,
             (depth - .01) * 10000 / 9999.99, depth}, {r, g, b, 1}
        };
    }
    static const unsigned indices[] = {0,1,2, 0,2,3, 0,1, 1,2, 2,3, 3,0};
    frame->batches[frame->batchCount++] = (EPBatch){frame->vertexCount, 6, 0};
    for (int i = 0; i < 6; ++i) frame->vertices[frame->vertexCount++] = corners[indices[i]];
    if (!p.outline) return;
    frame->batches[frame->batchCount++] = (EPBatch){frame->vertexCount, 8, 1};
    for (int i = 6; i < 14; ++i) {
        EPVertex v = corners[indices[i]];
        for (int k = 0; k < 3; ++k) v.color[k] = 1 - v.color[k];
        frame->vertices[frame->vertexCount++] = v;
    }
}

const EPFrame *ep_indy_render(EPIndy *show, int width, int height, float fraction) {
    EPFrame *frame = &show->frame;
    frame->vertexCount = frame->batchCount = 0;
    if (!show->steps || width <= 0 || height <= 0) return frame;
    double t = fmin(1, fmax(0, fraction));
    unsigned count = show->steps < Trail ? (unsigned)show->steps : Trail;
    bool growing = show->steps > 1 && show->steps <= Trail;
    double z = -.03 * (count - (growing ? 1 - t : 0));
    double wheel = sample(show, 0, t).wheel * M_PI / 180;
    double turn = 0;
    for (unsigned age = 0; age < count; ++age) {
        bool born = growing && age == count - 1;
        if (born && !t) break;
        Pose p = sample(show, age, t);
        for (unsigned copy = 0; copy < show->strands; ++copy) {
            drawSquare(frame, p, copy, turn, z, sin(wheel), cos(wheel),
                       (double)width / height, .12 * (born ? t : 1));
        }
        turn += p.twist + (show->strands == EPQuad ? 180 : 0);
        z += .06;
    }
    return frame;
}
