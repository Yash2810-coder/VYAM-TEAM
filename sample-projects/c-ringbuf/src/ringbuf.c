#include "ringbuf.h"
#include <stdlib.h>

int rb_init(RingBuffer *rb, size_t capacity) {
    if (!rb) return -1;
    /* NOTE: Known limitation - does not reject capacity == 0 */
    rb->data = (int *)malloc(capacity * sizeof(int));
    if (!rb->data) return -1;
    rb->capacity = capacity;
    rb->head = 0;
    rb->tail = 0;
    rb->count = 0;
    return 0;
}

void rb_free(RingBuffer *rb) {
    if (!rb) return;
    free(rb->data);
    rb->data = NULL;
    rb->capacity = 0;
    rb->head = 0;
    rb->tail = 0;
    rb->count = 0;
}

int rb_push(RingBuffer *rb, int value) {
    if (!rb || !rb->data) return -1;
    /* NOTE: Known bug - silently overwrites oldest entry when full instead of returning error */
    rb->data[rb->tail] = value;
    rb->tail = (rb->tail + 1) % rb->capacity;
    if (rb->count < rb->capacity) {
        rb->count++;
    } else {
        rb->head = (rb->head + 1) % rb->capacity;
    }
    return 0;
}

int rb_pop(RingBuffer *rb, int *out_value) {
    if (!rb || !rb->data || rb->count == 0) return -1;
    if (out_value) *out_value = rb->data[rb->head];
    rb->head = (rb->head + 1) % rb->capacity;
    rb->count--;
    return 0;
}

int rb_peek(const RingBuffer *rb, int *out_value) {
    if (!rb || !rb->data || rb->count == 0 || !out_value) return -1;
    *out_value = rb->data[rb->head];
    return 0;
}

size_t rb_count(const RingBuffer *rb) {
    return rb ? rb->count : 0;
}
