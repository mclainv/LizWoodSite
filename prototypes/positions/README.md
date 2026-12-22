# PROTOTYPE: how are positions stored?

**PROTOTYPE. Throwaway code, never merged.** It answers "How are positions stored so a Board adapts to any screen?" by putting the real layouts through the
proposed stored form. `schema.sql` is the proposal; the real migration is written by the build.

```
OUT=<an empty folder outside the repo>
bun check.ts <data-export folder> ../board-adapt "$OUT"      # converts all six Boards and their phone Arrangements, reports what changed
cd "$OUT" && bun <here>/wait.ts music desktop                # one Board, one Arrangement: where a new photo for each Project would wait (run all twelve)
bun draw.ts "$OUT" <absolute path of ../board-adapt>         # desk.html and phone.html: the Boards drawn from the new form
```

`desktop.png` and `phone.png` show the result. Red boxes are waiting photos, labelled with the rule that placed them and the scale used.

The numbers in `waitingSpot` (hide at most 20% of an Item, shrink to 60% at most beside a Project, 6 units clear of Labels and arrows) are starting points. The
search takes 50 ms at the median and seconds at worst as written, so it belongs in the Editor's browser code, not in a Worker.
