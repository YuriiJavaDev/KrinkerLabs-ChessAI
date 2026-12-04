// Builds an opening book from games in PGN files, for example the open Lichess game database (CC0).
//   node --experimental-strip-types tools/build-book.ts data/book.json 20 14 2000 games1.pgn games2.pgn
// Arguments: output file, minimum number of games a move must appear in, plies to record, minimum rating of both players,
// then the PGN files. Only use game collections whose licence allows it. The result goes to data/book.json.
import { readFileSync, writeFileSync } from "node:fs";
import { Board } from "../src/engine/board.ts";
import { parseSan, positionKey, type BookPositions } from "../src/engine/book.ts";
import { START_FEN, moveToUci } from "../src/engine/constants.ts";

const [output, minCountText, plyText, minRatingText, ...files] = process.argv.slice(2);
if (!output || files.length === 0) {
  console.error("usage: build-book.ts <out.json> <min count> <plies> <min rating> <games.pgn...>");
  process.exit(1);
}
const minCount = Number(minCountText);
const maxPly = Number(plyText);
const minRating = Number(minRatingText);

/** The moves of a game as plain tokens: comments, variations, move numbers and the result are removed. */
export function movesOf(text: string): string[] {
  let body = text.replace(/\{[^}]*\}/g, " ").replace(/;[^\n]*/g, " ").replace(/\$\d+/g, " ");
  for (let previous = ""; previous !== body; ) {
    previous = body;
    body = body.replace(/\([^()]*\)/g, " ");
  }
  return body
    .replace(/\d+\.(\.\.)?/g, " ")
    .split(/\s+/)
    .filter((token) => token && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(token));
}

const counts = new Map<string, Map<string, number>>();
const board = new Board();
let games = 0;
for (const file of files) {
  for (const chunk of readFileSync(file, "utf8").split(/\n(?=\[Event )/)) {
    const headers = chunk.split("\n").filter((line) => line.startsWith("["));
    const rating = (name: string): number => Number(headers.find((h) => h.startsWith(`[${name} `))?.match(/"(\d+)"/)?.[1] ?? Number.NaN);
    const white = rating("WhiteElo");
    const black = rating("BlackElo");
    if (minRating > 0 && !(white >= minRating && black >= minRating)) continue;
    board.setFen(START_FEN);
    const moves = movesOf(chunk.split("\n").filter((line) => !line.startsWith("[")).join(" "));
    for (let ply = 0; ply < Math.min(maxPly, moves.length); ply += 1) {
      const move = parseSan(board, moves[ply]);
      if (move === 0) break;
      const key = positionKey(board);
      const row = counts.get(key) ?? new Map<string, number>();
      row.set(moveToUci(move), (row.get(moveToUci(move)) ?? 0) + 1);
      counts.set(key, row);
      board.makeMove(move);
    }
    games += 1;
  }
}

const positions: BookPositions = {};
for (const [key, row] of counts) {
  const kept = Object.fromEntries([...row].filter(([, count]) => count >= minCount));
  if (Object.keys(kept).length > 0) positions[key] = kept;
}
writeFileSync(output, JSON.stringify({ version: 1, maxPly, positions }));
console.log(`${games} games read, ${Object.keys(positions).length} positions written to ${output}`);
