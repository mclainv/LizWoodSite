# PROTOTYPE: can About's lettering be re-wrapped for a phone?

**PROTOTYPE. Throwaway code, never merged.** It answers "Can About's lettering be re-wrapped for a phone without looking patched?"

`cut.py` finds the pen strokes of a paragraph, sorts them into lines and words, and checks every cut against the known words. `set.py` sets the words in
lines of 366 Board units. Each word keeps its own height on the line and the space Liz left after it. Loose strokes go to the letter nearest to them;
three ticks of "&" signs had to be named by hand. `python set.py 20` writes the four pictures, at 20 units from line to line.

`before-and-after.jpg` shows About on a phone with today's paragraphs and with these.
