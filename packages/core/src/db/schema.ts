import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  index,
  integer,
  json,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { LIMITS } from "@cs/shared";

const vector = customType<{ data: number[]; driverData: string; config: { dimensions: number } }>({
  dataType: (config) => `vector(${config?.dimensions})`,
  toDriver: (value) => `[${value.join(",")}]`,
  fromDriver: (value) => value.slice(1, -1).split(",").map(Number),
});

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

const id = () =>
  uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`);
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable(
  "users",
  {
    id: id(),
    email: text("email"),
    passwordHash: text("password_hash"),
    isGuest: boolean("is_guest").notNull().default(false),
    isSystem: boolean("is_system").notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex("users_email_lower_idx").on(sql`lower(${table.email})`)],
);

// Shape expected by connect-pg-simple.
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: json("sess").notNull(),
    expire: timestamp("expire", { precision: 6 }).notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

export const roles = pgTable(
  "roles",
  {
    id: id(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [index("roles_owner_id_idx").on(table.ownerId)],
);

export const resumes = pgTable(
  "resumes",
  {
    id: id(),
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    candidateName: text("candidate_name"),
    status: text("status", { enum: ["queued", "processing", "ready", "failed"] })
      .notNull()
      .default("queued"),
    failureReason: text("failure_reason"),
    pageCount: integer("page_count"),
    createdAt: createdAt(),
  },
  (table) => [
    index("resumes_role_id_idx").on(table.roleId),
    index("resumes_owner_id_idx").on(table.ownerId),
    check("resumes_status_check", sql`${table.status} in ('queued', 'processing', 'ready', 'failed')`),
  ],
);

export const resumeFiles = pgTable("resume_files", {
  resumeId: uuid("resume_id")
    .primaryKey()
    .references(() => resumes.id, { onDelete: "cascade" }),
  bytes: bytea("bytes").notNull(),
});

export const chunks = pgTable(
  "chunks",
  {
    id: id(),
    resumeId: uuid("resume_id")
      .notNull()
      .references(() => resumes.id, { onDelete: "cascade" }),
    ordinal: integer("ordinal").notNull(),
    page: integer("page"),
    paragraph: integer("paragraph"),
    charStart: integer("char_start").notNull(),
    charEnd: integer("char_end").notNull(),
    text: text("text").notNull(),
    tsv: tsvector("tsv").generatedAlwaysAs(sql`to_tsvector('english', text)`),
    embedding: vector("embedding", { dimensions: LIMITS.embeddingDim }).notNull(),
  },
  (table) => [
    index("chunks_resume_id_idx").on(table.resumeId),
    index("chunks_tsv_idx").using("gin", table.tsv),
    index("chunks_embedding_idx").using("hnsw", table.embedding.op("vector_cosine_ops")),
  ],
);

export const chats = pgTable(
  "chats",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    resumeId: uuid("resume_id").references(() => resumes.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [
    index("chats_user_id_idx").on(table.userId),
    index("chats_role_id_idx").on(table.roleId),
    index("chats_resume_id_idx").on(table.resumeId),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: id(),
    chatId: uuid("chat_id")
      .notNull()
      .references(() => chats.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["question", "answer"] }).notNull(),
    body: jsonb("body").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index("messages_chat_id_idx").on(table.chatId),
    check("messages_kind_check", sql`${table.kind} in ('question', 'answer')`),
  ],
);
