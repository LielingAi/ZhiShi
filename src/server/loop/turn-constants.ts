/**
 * turn 常量（W4：从 chat-engine 抽出，供 chat-engine / turn-runner 共用）。
 */

/** 1.6.9 #1：空产出 turn 的自动续跑上限（连续 1 次仍空 → 停止并升级；
 *  1.6.10：2 → 1——reasoning 模型的 thinking-only 回合合法存在，多续一次
 *  就多一次被点燃长文的机会）。 */
export const EMPTY_TURN_CONTINUE_LIMIT = 1;

/** 续跑提示文本（合成 user 消息——气泡可见，诚实不伪装）。
 *  1.6.10：只喊「继续」——绝不索要总结（1.6.9 的「请明确给出结论总结」
 *  会把 thinking 型模型点燃成数万 token 的长篇，实机回归）。 */
export const EMPTY_TURN_CONTINUE_TEXT =
  '[系统] 上一回合没有任何可见产出（输出可能全耗在思考或被截断）。请继续未完成的工作——不要写总结，该干什么干什么。';

/**
 * 串行工具调用追加段(provider.serialToolCalls 为真时拼进系统提示)。
 * 源头掐并发 tool_call(部分网关只配对第一个 tool_result)。
 */
export const SERIAL_TOOL_CALL_RULE =
  '工具调用规则:一次只发起一个工具调用,拿到结果后再决定下一步;' +
  '绝不在同一条消息里并发多个工具调用(本端点不支持)。';
