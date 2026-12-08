CFLAGS ?= -O2
CFLAGS += -std=c99 -Wall -Wextra
PREFIX ?= /usr

all: sa818

sa818: sa818.c
	$(CC) $(CPPFLAGS) $(CFLAGS) $(LDFLAGS) -o $@ $<

install: sa818
	install -D -m 0755 sa818 $(DESTDIR)$(PREFIX)/bin/sa818

clean:
	rm -f sa818

.PHONY: all install clean
