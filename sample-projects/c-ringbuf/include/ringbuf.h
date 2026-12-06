#ifndef RINGBUF_H
#define RINGBUF_H

#include <stddef.h>

typedef struct {
    int *data;
    size_t capacity;
    size_t head;
    size_t tail;
    size_t count;
} RingBuffer;

int rb_init(RingBuffer *rb, size_t capacity);
void rb_free(RingBuffer *rb);
int rb_push(RingBuffer *rb, int value);
int rb_pop(RingBuffer *rb, int *out_value);
int rb_peek(const RingBuffer *rb, int *out_value);
size_t rb_count(const RingBuffer *rb);

#endif
