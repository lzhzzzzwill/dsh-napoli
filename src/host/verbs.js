/**
 * 工具名 → 办公室动作。
 *
 * 表演层的地基：智能体不是在"忙"，是在做一件具体的事。
 * 这张表按本机真实的工具清单校准过；认不出来的落「鼓捣工具」，不编动作。
 *
 * 顺序即优先级：先匹配到的赢（例如 office_dispatch 先于 office_ 命中）。
 * @author willzh
 */

export const TOOL_VERBS = [
  [/^office_dispatch$/, '派活'],
  [/^office_/, '开事务所'],
  [/^(ask_user|request_secret|exit_plan_mode)/, '举牌等人'],
  [/^(write|edit)$/, '打字'],
  [/^(read_image|modlens_read_image)$/, '看图'],
  [/^(bash|job_)/, '敲命令'],
  [/^(web_search|web_fetch|dsh_browser_)/, '上网'],
  [/^(schedule_)/, '排日程'],
  [/^(rw_)/, '连远程'],
  [/^(remember|forget)$/, '记东西'],
  [/^(present|dsh_im_return_file)$/, '交东西'],
  [
    /^(plugin_manager|save_capability|delete_capability|attach_capability|detach_capability|create_skill|skill|list_capabilities|list_models|list_secrets|load_workspace_dependencies|cordis_inspect)$/,
    '装能力',
  ],
  [
    /^(subagent|workflow|send_message|message_bot|post_to_group|group_relay|team_task_|create_bot|update_bot|stop_bot|create_group|update_group|delete_group|list_agents|wait_agent|list_bots)/,
    '派活',
  ],
  [/^(todo_write|create_goal|get_goal|update_goal)$/, '排计划'],
  [/^(read|glob|grep|recall|list_|read_browser|read_own_chat|read_group_chat|dsh_im_group)/, '翻文件'],
];

/** 值得进事件流的动作（其余只改工位显示，避免把事件流刷成工具日志）。 */
export const NOTABLE = new Set(['派活', '举牌等人', '交东西']);

export function verbOf(toolName) {
  const name = String(toolName ?? '');
  for (const [pattern, verb] of TOOL_VERBS) if (pattern.test(name)) return verb;
  return name ? '鼓捣工具' : '发呆';
}
