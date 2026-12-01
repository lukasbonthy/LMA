import { primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const wisdomLikes = sqliteTable('wisdom_likes', {
  clip: text('clip').notNull(),
  actor: text('actor').notNull(),
}, (table) => [primaryKey({ columns: [table.clip, table.actor] })]);

export const wisdomViews = sqliteTable('wisdom_views', {
  clip: text('clip').notNull(),
  actor: text('actor').notNull(),
  playId: text('play_id').notNull(),
}, (table) => [primaryKey({ columns: [table.clip, table.actor, table.playId] })]);
