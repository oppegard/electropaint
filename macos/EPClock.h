#pragma once
#include <math.h>
#include <stdbool.h>

typedef struct { double last, remainder; bool anchored; } EPClock;
typedef struct { unsigned steps; float fraction; } EPClockUpdate;

static inline EPClockUpdate ep_clock_advance(EPClock *clock, double timestamp) {
    const double stepsPerSecond = 36.0;
    if (!clock->anchored) {
        clock->last = timestamp;
        clock->anchored = true;
    }
    double elapsed = fmax(0, timestamp - clock->last);
    if (timestamp > clock->last) clock->last = timestamp;
    clock->remainder += fmin(elapsed, 8.0 / stepsPerSecond);
    unsigned steps = (unsigned)floor(clock->remainder * stepsPerSecond + 1e-8);
    clock->remainder = fmax(0, clock->remainder - steps / stepsPerSecond);
    return (EPClockUpdate){steps, (float)(clock->remainder * stepsPerSecond)};
}
static inline void ep_clock_pause(EPClock *clock) { clock->anchored = false; }
