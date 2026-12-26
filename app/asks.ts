// `bun run asks claude`: has an agent make each of the sample asks (server/asks/samples.ts), as the
// app would, and lays the results side by side. No window shows. It works on the plan the person is
// signed in to, so it's theirs alone to start: never an agent's, nor a run's on GitHub.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isatty } from 'node:tty';
import { app } from 'electron';
import { runServer } from './server.ts';

if (!isatty(0)) {
	console.error(
		'This has a real agent make prototypes, on the plan it is signed in to, so it only starts from a terminal someone types in.',
	);
	process.exit(1);
}

if (process.platform === 'darwin') app.setActivationPolicy('prohibited');
const own = mkdtempSync(join(tmpdir(), 'artifacts-asks-'));
app.setPath('userData', own);
process.on('exit', () => rmSync(own, { recursive: true, force: true }));
// As the app's own window does, it looks up no names (main.ts).
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND , EXCLUDE 127.0.0.1');
// Its hidden windows come and go, and it goes on.
app.on('window-all-closed', () => {});

app.whenReady().then(async () => {
	const { link, ended } = runServer('server/asks/run.ts', process.argv.slice(2), {});
	// It can end before it serves anything, having said why.
	link.catch(() => {});
	app.exit(await ended);
});
