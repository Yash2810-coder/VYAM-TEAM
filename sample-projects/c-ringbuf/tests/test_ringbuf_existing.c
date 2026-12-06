#include "ringbuf.h"
#include <stdio.h>
#include <assert.h>

int main(void) {
    RingBuffer rb;
    assert(rb_init(&rb, 3) == 0);
    assert(rb_push(&rb, 10) == 0);
    assert(rb_push(&rb, 20) == 0);
    assert(rb_count(&rb) == 2);

    int val = 0;
    assert(rb_peek(&rb, &val) == 0 && val == 10);
    assert(rb_pop(&rb, &val) == 0 && val == 10);
    assert(rb_pop(&rb, &val) == 0 && val == 20);
    assert(rb_count(&rb) == 0);

    rb_free(&rb);
    printf("Existing C regression tests passed!\n");
    return 0;
}
