/**
 * The pairs in the answers InlineQuestionPrompt sends: "Q1: question" with "A1: answer" on the next
 * line, one pair per paragraph, and "Comment: comment" under the answer when one was added. Returns
 * none when the text is not in that shape, so it can show as it was written.
 *
 * @param {string} text
 * @returns {{ question: string; answer: string; comment: string | null }[]}
 */
export function parseQuestionAnswers(text) {
  const blocks = text.trim().split(/\n\n(?=Q\d+: )/);
  /** @type {{ question: string; answer: string; comment: string | null }[]} */
  const pairs = [];

  for (let index = 0; index < blocks.length; index++) {
    const match = blocks[index].match(
      /^Q(\d+): ([\s\S]*?)\nA\1: ([\s\S]*?)(?:\nComment: ([\s\S]*))?$/
    );

    if (!match || Number(match[1]) !== index + 1) return [];

    pairs.push({ question: match[2], answer: match[3], comment: match[4] ?? null });
  }

  return pairs;
}
