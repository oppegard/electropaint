#pragma once
#include "EPIndy.h"
#include <stdbool.h>
#include <stdlib.h>
#include <string.h>

static inline bool ep_parse_seed(const char *text, uint32_t *seed) {
    if (!text || !*text || strspn(text, "0123456789") != strlen(text)) return false;
    unsigned long value = strtoul(text, NULL, 10);
    if (value > UINT32_MAX) return false;
    *seed = (uint32_t)value;
    return true;
}

static inline bool ep_preview_options(int argc, const char *const argv[],
                                      const char *environmentSeed, uint32_t clockSeed,
                                      EPIndyOptions *options) {
    *options = (EPIndyOptions){clockSeed, EPSingle};
    ep_parse_seed(environmentSeed, &options->seed);
    for (int i = 1; i < argc; ++i) {
        if (!strcmp(argv[i], "-q")) {
            options->strands = EPQuad;
        } else if (!strcmp(argv[i], "--seed")) {
            if (++i == argc || !ep_parse_seed(argv[i], &options->seed)) return false;
        } else if (strncmp(argv[i], "-psn_", 5) != 0) {
            return false;
        }
    }
    return true;
}
