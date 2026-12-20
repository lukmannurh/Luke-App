-- UI audit 20 Dec 2026: users can delete their own global chat messages.
-- Replies pointing at a deleted message keep their row; parent_id is
-- nulled by the FK if it exists, otherwise the client simply finds no
-- parent and renders without the quote block.
grant delete on public.global_chat to authenticated;

drop policy if exists "users_delete_own_chat_messages" on public.global_chat;
create policy "users_delete_own_chat_messages"
  on public.global_chat
  for delete
  to authenticated
  using (auth.uid() = user_id);
