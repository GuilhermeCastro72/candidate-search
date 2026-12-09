// Starts the local database and makes sure the test database exists.
// Postgres init scripts only run on an empty volume, so this check covers existing volumes too.
import { execFileSync } from "node:child_process";

const TEST_DB = "candidate_search_test";

const run = (args, options = {}) =>
  execFileSync("docker", ["compose", ...args], { encoding: "utf8", ...options });

const psql = (sql) => run(["exec", "-T", "db", "psql", "-U", "postgres", "-tAc", sql]).trim();

run(["up", "-d", "--wait", "db"], { stdio: "inherit" });

if (psql(`SELECT 1 FROM pg_database WHERE datname = '${TEST_DB}'`) === "1") {
  console.log(`Database ${TEST_DB} already exists.`);
} else {
  psql(`CREATE DATABASE ${TEST_DB}`);
  console.log(`Created database ${TEST_DB}.`);
}
