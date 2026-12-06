#include "ratelimiter.hpp"
#include <cassert>
#include <iostream>

int main() {
    TokenBucketLimiter limiter(5.0, 2.0);
    assert(limiter.availableTokens() == 5.0);
    assert(limiter.allowRequest(3.0) == true);
    assert(limiter.availableTokens() == 2.0);
    assert(limiter.allowRequest(4.0) == false);
    limiter.refill(1.0);
    assert(limiter.availableTokens() == 4.0);
    limiter.reset();
    assert(limiter.availableTokens() == 5.0);
    std::cout << "Existing C++ regression tests passed!" << std::endl;
    return 0;
}
