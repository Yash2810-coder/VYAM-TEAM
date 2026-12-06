#include "ratelimiter.hpp"
#include <algorithm>

TokenBucketLimiter::TokenBucketLimiter(double capacity, double refillRatePerSec)
    : capacity_(capacity), tokens_(capacity), refillRatePerSec_(refillRatePerSec) {}

bool TokenBucketLimiter::allowRequest(double cost) {
    /* NOTE: Known bug - does not reject negative/zero cost */
    if (tokens_ >= cost) {
        tokens_ -= cost;
        return true;
    }
    return false;
}

void TokenBucketLimiter::refill(double elapsedSeconds) {
    /* NOTE: Known bug - does not ignore negative elapsedSeconds or clamp cleanly */
    tokens_ += elapsedSeconds * refillRatePerSec_;
    if (tokens_ > capacity_) {
        tokens_ = capacity_;
    }
}

double TokenBucketLimiter::availableTokens() const {
    return tokens_;
}

void TokenBucketLimiter::reset() {
    tokens_ = capacity_;
}
