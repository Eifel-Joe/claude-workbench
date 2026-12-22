#!/usr/bin/env bash
# Sourced by the suites that check whether text fits a phone's terminal.

# Terminal cells per line of stdin, one number per line. Emoji take two cells.
# U+FE0F (emoji style) counts as one more: whether it widens the character in
# front of it depends on the terminal, so the wider case is assumed. Works on
# bytes, because mawk (CI) knows no UTF-8; not wc -L, which goes by the locale.
cells() {
    LC_ALL=C awk '
        BEGIN { for (i = 1; i < 256; i++) ord[sprintf("%c", i)] = i }
        {
            width = 0
            for (i = 1; i <= length($0); i++) {
                b = ord[substr($0, i, 1)]
                if (b >= 240) width += 2
                else if (b >= 224) {
                    cp = (b - 224) * 4096 + (ord[substr($0, i + 1, 1)] - 128) * 64 + ord[substr($0, i + 2, 1)] - 128
                    width += (cp == 9193 || cp == 10060) ? 2 : 1   # U+23E9, U+274C
                }
                else if (b >= 192 || b < 128) width++
            }
            print width
        }'
}

# Widest line of stdin.
widest() {
    cells | sort -n | tail -n 1
}
