CFLAGS ?= -O2
CFLAGS += -std=c99 -pedantic -Wall -Wextra -Wshadow -Wconversion -Wsign-conversion \
  -Wformat=2 -Wstrict-prototypes -Wmissing-prototypes -Wcast-qual -Wwrite-strings \
  -Wundef -Wvla -Wswitch-enum -Wimplicit-fallthrough
PREFIX ?= /usr

all: sa818

sa818: sa818.c
	$(CC) $(CPPFLAGS) $(CFLAGS) $(LDFLAGS) -o $@ $<

install: sa818
	install -D -m 0755 sa818 $(DESTDIR)$(PREFIX)/bin/sa818

clean:
	rm -f sa818

.PHONY: all install clean
