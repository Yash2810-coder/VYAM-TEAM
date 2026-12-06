#ifndef RATELIMITER_HPP
#define RATELIMITER_HPP

class TokenBucketLimiter {
private:
    double capacity_;
    double tokens_;
    double refillRatePerSec_;

public:
    TokenBucketLimiter(double capacity, double refillRatePerSec);
    bool allowRequest(double cost = 1.0);
    void refill(double elapsedSeconds);
    double availableTokens() const;
    void reset();
};

#endif
