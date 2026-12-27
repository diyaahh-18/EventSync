/* global module */
// Venue names and board status never enter the model. The surrounding words
// are the only inputs. Scoring and comparison are deliberately separate.
(function (root) {
  function features(text, hit) {
    const tokens = (s) => s.toLowerCase().match(/[a-z']+/g) || [];
    const left = tokens(
      text
        .slice(Math.max(0, hit.start - 90), hit.start)
        .split(/[.!?;\n]/)
        .pop(),
    )
      .slice(-4)
      .reverse();
    const right = tokens(
      text.slice(hit.end, hit.end + 90).split(/[.!?;\n]/)[0],
    ).slice(0, 4);
    return [left, right].flatMap((words, i) => {
      const side = i ? "R" : "L";
      const f = words.map((word, k) => side + k + ":" + word);
      if (words.length >= 2) f.push(side + ":" + words.slice(0, 2).join("_"));
      return f;
    });
  }
  function infer(text, hits, weights) {
    const venues = hits.filter((h) => h.key === "venue");
    if (
      venues.length !== 2 ||
      venues[0].raw.toLowerCase() === venues[1].raw.toLowerCase()
    )
      return null;
    const neutral = {
      choice: null,
      reason: "The destination is unclear. Confirm it with the organizer.",
    };
    if (
      /\?|\b(or|might|maybe|possibly|either|if|could|pending|unless|rumou?r|unconfirmed|tentative|tbc|cancelled|canceled)\b/i.test(
        text,
      )
    )
      return neutral;
    const scores = venues.map((h) =>
      features(text, h).reduce((v, k) => v + (weights[k] || 0), 0),
    );
    const winner = scores[0] > scores[1] ? 0 : 1;
    if (scores[winner] < 0.95 || scores[1 - winner] > -0.95) return neutral;
    return { choice: venues[winner].raw, other: venues[1 - winner].raw };
  }
  function compare(text, board, hits) {
    const result = infer(text, hits, root.venueWeights);
    if (!result) return null;
    const index = board.events.findLastIndex((e) =>
      ["approval", "original"].includes(e.kind),
    );
    const approved = board.events[index]?.details.venue;
    if (!approved || approved !== board.approved.venue) return null;
    const clean = (v) => v.trim().toLowerCase().replace(/\s+/g, " ");
    return {
      ...result,
      approved,
      entry: board.entries[index].id,
      status: !result.choice
        ? "unclear"
        : clean(result.choice) === clean(approved)
          ? "consistent"
          : "conflict",
    };
  }
  if (typeof module !== "undefined")
    module.exports = { features, infer, compare };
  else root.venueAI = { compare };
})(globalThis);
