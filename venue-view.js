// Render all source strings as text. This panel has no write or export path.
(function () {
  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }
  function explain(target, text, board, source) {
    const result = window.venueAI.compare(
      text,
      board,
      window.findFields(text, board),
    );
    target.replaceChildren();
    if (!result) return;
    target.dataset.state = result.status;
    const heading = el(
      "strong",
      result.status === "unclear"
        ? "Check the wording"
        : result.status === "consistent"
          ? "Likely destination agrees"
          : "Possible reversed move",
      "aiTitle",
    );
    target.append(
      heading,
      el(
        "p",
        result.choice
          ? "The message appears to send people to " +
              result.choice +
              ". It mentions " +
              result.other +
              " as the old venue."
          : result.reason,
      ),
    );
    const row = el("div", "", "aiSource");
    row.append(
      el("small", source + " · " + result.entry),
      el("b", result.approved),
    );
    target.append(row);
    const detail = el("details");
    detail.append(
      el("summary", "How this was checked"),
      el(
        "p",
        "A small classifier trained on synthetic English phrases compares nearby words without seeing venue names or the approved answer. It can be wrong. The reference comes from the last organizer decision on local Blackboard " +
          board.id +
          ". Review both mentions before sharing.",
      ),
    );
    target.append(detail);
    return result;
  }
  function demo(panel, board, receipt) {
    const records = board.events.flatMap((e, i) =>
      ["original", "approval"].includes(e.kind)
        ? [{ ...e, id: board.entries[i].id }]
        : [],
    );
    const last = records.at(-1);
    const first = records.findLast(
      (e) => e.details.venue !== last.details.venue,
    );
    if (!first || last.details.venue !== board.approved.venue) return;
    if (
      receipt &&
      (!receipt.match ||
        receipt.id !== board.id ||
        receipt.approvalEntry !== last.id ||
        receipt.approved.venue !== last.details.venue)
    )
      return;
    const a = first.details.venue,
      b = last.details.venue;
    const section = el("section", "", "aiLab");
    const bar = el("div", "", "aiModes");
    const output = el("div", "", "aiOutput");
    output.setAttribute("aria-live", "polite");
    section.append(
      el("small", "LOCAL AI   /   VENUE CHECK"),
      el("h3", "Which way did the event move?"),
      el("p", "Change the sentence. The approval stays fixed."),
      bar,
      output,
    );
    const examples = [
      ["New venue", "We moved from " + a + " to " + b + "."],
      ["Reverse direction", "We moved from " + b + " to " + a + "."],
      ["Unclear", a + " or " + b + "?"],
    ];
    const source = receipt ? "Fresh Irys read" : "Irys approval";
    for (const [label, text] of examples) {
      const button = el("button", label);
      button.type = "button";
      button.onclick = () => {
        for (const child of bar.children)
          child.setAttribute("aria-pressed", String(button === child));
        const target = el("div", "", "aiNote");
        const result = explain(target, text, board, source);
        if (!target.childNodes.length)
          target.textContent =
            "Couldn’t identify exactly two venues. Review manually.";
        output.replaceChildren(el("blockquote", text), target);
        const compare = el("details", "", "aiReplay");
        compare.append(el("summary", "Same message, two approvals"));
        const comparison = el("div");
        for (const [label, event] of [
          ["Earlier", first],
          ["Latest", last],
        ]) {
          const row = el("div", "", "aiHistoryRow");
          const outcome = !result?.choice
            ? "Review"
            : event.details.venue === result.choice
              ? "Agrees"
              : "Conflicts";
          row.append(
            el("span", label + " · " + event.id),
            el("b", event.details.venue),
            el("strong", outcome),
          );
          comparison.append(row);
        }
        compare.append(
          comparison,
          el(
            "p",
            "The words stay the same. Irys supplies the order of the stored records. EventSync uses the latest organizer approval and ignores late copies when choosing the schedule.",
          ),
        );
        output.append(compare);
      };
      bar.append(button);
    }
    bar.firstChild.click();
    section.append(
      el(
        "p",
        "With the board ID alone, a stateless checker has no approved venue to compare. Supplying the same approval gives it the same answer.",
        "aiCaption",
      ),
    );
    panel.append(section);
  }
  window.venueView = { demo, explain };
})();
