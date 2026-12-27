#!/bin/bash
# Each frame of the clip whose picture isn't the one before it, by its time, and sheets of them.
cd trial-out; mv video/*.webm raw.webm; rmdir video frames



ffmpeg -v error -ss 1.9 -i raw.webm -c:v libvpx-vp9 -crf 24 -b:v 0 pinch.webm
