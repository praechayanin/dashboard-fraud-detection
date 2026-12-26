import crypto from "node:crypto";

const TOKEN_SECRET =
  process.env.AUTH_TOKEN_SECRET || "baac-fraud-prototype-secret-change-in-prod";
const INGEST_API_KEY = process.env.INGEST_API_KEY || "baac-ingest-dev-key";
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 32).toString("hex");
}

function makeUser(username, name, role, roleLabel, plainPassword) {
  const salt = `baac-salt-${username}`;
  return {
    username,
    name,
    role,
    roleLabel,
    salt,
    passwordHash: hashPassword(plainPassword, salt),
  };
}

// Prototype operator directory (matches web/src/types/ui.ts OPERATOR_PROFILES)
const USERS = [
  makeUser("op101", "OP-101 พิมพ์ชนก", "SENIOR_MANAGER", "Senior Risk Manager", "baac1234"),
  makeUser("op102", "OP-102 ธนวัฒน์", "ANALYST", "Fraud Analyst", "baac1234"),
  makeUser("op103", "OP-103 กมลชนก", "ANALYST", "Fraud Analyst", "baac1234"),
  makeUser("op104", "OP-104 ศิริศักดิ์", "SENIOR_MANAGER", "Team Lead", "baac1234"),
];

function toPublicUser(u) {
  return {
    username: u.username,
    name: u.name,
    role: u.role,
    roleLabel: u.roleLabel,
  };
}

export function listDemoUsers() {
  return USERS.map(toPublicUser);
}

export function authenticateUser(username, password) {
  const cleanUser = String(username || "").trim().toLowerCase();
  const user = USERS.find((u) => u.username === cleanUser);
  if (!user || typeof password !== "string") return null;

  const candidate = Buffer.from(hashPassword(password, user.salt), "hex");
  const expected = Buffer.from(user.passwordHash, "hex");
  if (candidate.length !== expected.length || !crypto.timingSafeEqual(candidate, expected)) {
    return null;
  }

  const publicUser = toPublicUser(user);
  const payload = {
    ...publicUser,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", TOKEN_SECRET).update(encoded).digest("base64url");
  return {
    token: `${encoded}.${sig}`,
    user: publicUser,
  };
}

export function verifyToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", TOKEN_SECRET)
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!payload.exp || Date.now() > payload.exp) return null;
    return {
      username: payload.username,
      name: payload.name,
      role: payload.role,
      roleLabel: payload.roleLabel,
    };
  } catch {
    return null;
  }
}

export function extractBearerToken(req) {
  const header = req.headers?.authorization || "";
  if (header.startsWith("Bearer ")) {
    return header.slice(7).trim();
  }
  return null;
}

export function requireAuth(req, res, next) {
  const token = extractBearerToken(req);
  const user = verifyToken(token);
  if (!user) {
    return res.status(401).json({
      error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ (Unauthorized)",
    });
  }
  req.user = user;
  return next();
}

export function requireManager(req, res, next) {
  if (!req.user || req.user.role !== "SENIOR_MANAGER") {
    return res.status(403).json({
      error: "เฉพาะสิทธิ์ Senior Risk Manager / Team Lead เท่านั้นที่สามารถดำเนินการนี้ได้ (Forbidden)",
    });
  }
  return next();
}

export function requireAuthOrApiKey(req, res, next) {
  const apiKey = req.headers?.["x-api-key"];
  if (apiKey && apiKey === INGEST_API_KEY) {
    req.user = {
      username: "pipeline",
      name: "SYSTEM (API Key)",
      role: "SENIOR_MANAGER",
      roleLabel: "Ingest Pipeline",
    };
    return next();
  }
  return requireAuth(req, res, next);
}
