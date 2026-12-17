#pragma once
#include "EPAdapter.h"

typedef enum { EPSingle = 1, EPQuad = 4 } EPStrands;
typedef struct { uint32_t seed; EPStrands strands; } EPIndyOptions;
typedef struct EPIndy EPIndy;
EPIndy *ep_indy_create(EPIndyOptions options);
void ep_indy_destroy(EPIndy *show);
void ep_indy_step(EPIndy *show);
// Reuses the show's frame storage. Drawing never advances the show.
const EPFrame *ep_indy_render(EPIndy *show, int width, int height, float fraction);
