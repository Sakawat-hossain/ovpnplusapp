// Desktop entries contain an executable and arguments, not shell syntax.
// The app list has already expanded the supported desktop field codes.
export function linuxLaunchArgs(command, exists) {
  if (typeof command !== "string" || /[\0\r\n]/.test(command))
    throw new Error("Invalid application command");
  if (command.startsWith("/") && exists(command)) return [command];

  const args = [];
  let word = "", quote = "", started = false, escaped = false;
  for (const ch of command) {
    if (escaped) {
      word += ch;
      escaped = false;
    } else if (ch === "\\" && quote !== "'") {
      escaped = true;
    } else if (quote) {
      if (ch === quote) quote = "";
      else word += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === " " || ch === "\t") {
      if (started) args.push(word);
      word = "";
      started = false;
      continue;
    } else {
      word += ch;
    }
    started = true;
  }
  if (started) args.push(word);
  if (escaped || quote || !args[0] || args[0].startsWith("-"))
    throw new Error("Invalid application command");
  return args;
}

export function linuxLaunchRequest(args) {
  const [binary, ...rest] = args;
  // The daemon checks the leading executable before permitting launch.
  if (binary.includes('"')) throw new Error("Invalid executable path");
  return [/\s/.test(binary) ? '"' + binary + '"' : binary, ...rest].join(" ");
}
