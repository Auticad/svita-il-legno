#!/bin/bash
cd /home/claude/svita-il-legno/tools
( node gen8.js 6 21 70 wv/W1.json 3 1 > wv/W1.log; node gen8.js 7 23 100 wv/W3.json 3 1 > wv/W3.log; node gen8.js 8 25 130 wv/W5.json 3 2 > wv/W5.log ) &
( node gen8.js 6 22 70 wv/W2.json 3 1 > wv/W2.log; node gen8.js 7 24 100 wv/W4.json 3 2 > wv/W4.log; node gen8.js 8 26 130 wv/W6.json 3 2 > wv/W6.log ) &
wait
