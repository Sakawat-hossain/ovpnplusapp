const test = require("node:test");
const assert = require("node:assert/strict");
const helper = import("../src/daemon-client/linux-launch.mjs");
const missing = () => false;

test("Linux file picker preserves spaces in real executable paths", async () => {
  const { linuxLaunchArgs, linuxLaunchRequest } = await helper;
  const path = "/opt/Apps/Example Browser";
  const args = linuxLaunchArgs(path, input => input === path);
  assert.deepEqual(args, [path]);
  assert.equal(linuxLaunchRequest(args), '"' + path + '"');
});

test("Linux desktop arguments retain quoted words, escapes and empty values", async () => {
  const { linuxLaunchArgs } = await helper;
  assert.deepEqual(linuxLaunchArgs('"/opt/My App" --profile "Work One" a\\ b ""', missing),
    ["/opt/My App", "--profile", "Work One", "a b", ""]);
});

test("Shell metacharacters stay literal arguments", async () => {
  const { linuxLaunchArgs } = await helper;
  assert.deepEqual(linuxLaunchArgs('browser "$HOME" "A&B" ";" "|"', missing),
    ["browser", "$HOME", "A&B", ";", "|"]);
});

test("Reject malformed Linux launch commands", async () => {
  const { linuxLaunchArgs } = await helper;
  for (const command of ["", "  ", "-h", '""', "a\\", "'oops", "a\nb", "a\0b"])
    assert.throws(() => linuxLaunchArgs(command, missing));
});
