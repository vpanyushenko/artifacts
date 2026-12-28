#!/bin/bash
# Inter in place of the font a Mac has, which it's close to in width and shape.
set -e
sudo apt-get install -y fonts-inter > /dev/null 2>&1 || { sudo apt-get update > /dev/null 2>&1; sudo apt-get install -y fonts-inter > /dev/null 2>&1; }
mkdir -p ~/.config/fontconfig
cat > ~/.config/fontconfig/fonts.conf <<'XML'
<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
<match target="pattern"><test name="family"><string>system-ui</string></test><edit name="family" mode="assign" binding="strong"><string>Inter</string></edit></match>
<match target="pattern"><test name="family"><string>sans-serif</string></test><edit name="family" mode="assign" binding="strong"><string>Inter</string></edit></match>
</fontconfig>
XML
fc-cache -f; fc-match system-ui; fc-match sans-serif
