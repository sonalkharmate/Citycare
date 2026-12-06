const API = process.env.CITYCARE_API ?? "http://127.0.0.1:8787";
const TOKEN = process.env.SEED_TOKEN ?? "dev-seed-token-citycare";

const response = await fetch(`${API}/api/bootstrap`, {
  method: "POST",
  headers: { "x-seed-token": TOKEN, "content-type": "application/json" },
});

const payload = await response.json().catch(() => ({}));
if (!response.ok) {
  console.error(`Seed failed (${response.status}):`, payload);
  process.exit(1);
}
console.log(payload.seeded ? "Seed complete:" : "Seed skipped:", payload);
