import { closeDb, openDb, syncSeeds } from "./db.js";
import { runRefresh } from "./refresh.js";

const db = openDb();
syncSeeds(db);
const report = await runRefresh(db);
console.log(report.summary);
closeDb(db);
process.exit(report.ok ? 0 : 1);
