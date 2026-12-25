/**
 * Feishu prompt-craft library → non-blocking advisory lint.
 * Surfaces three common failures found in the imported skills:
 *  1) Ref2VA reference roles not stated (what to inherit, what NOT to copy)
 *  2) Action verbs without consequence (attack → response/result)
 *  3) Multi-shot group with no ending state for handoff.
 * These are ADVISORY only; existing hard gates stay in cameraLintPrompt/groupLint.
 */

const ATTACK_RE = /\b(?:punches?|punching|kicks?|kicking|strikes?|striking|slashes?|slashing|swings?|swinging|lunges?|lunging|smashes?|smashing|slams?|slamming|claws?|clawing|bites?|biting|tackles?|tackling|stabs?|stabbing|whips?|whipping|throws?|throwing)\b/i;
const RESULT_RE = /\b(?:staggers?|staggered|recoils?|recoiled|stumbles?|stumbled|blocks?|blocked|parr(?:y|ies|ied)|dodges?|dodged|deflects?|deflected|misses?|missed|hits?|hit|cracks?|cracked|shatters?|shattered|breaks?|broke(?:n)?|knocked|knocks|throws? (?:him|her|them|it)|thrown|tumbles?|tumbled|collapses?|collapsed|slams? (?:into|against|down)|slid(?:es|ing)?|sparks?|bursts?|erupts?|gashes?|bleed(?:s|ing)?|hurt|injur(?:y|ed)|falls?|fell|topples?|toppled|hurls?|hurled|drives? back|reels?|stunned|winded|dents?|dented|splits?|split|snaps?|snapped|bends?|bent|crumbles?|crumbled|collide(?:s|d)?|impacts?|releases?|released|flies|flying|slid(?:es|ing)?|swept)\b/i;
const REF_ROLE_RE = /\b(?:defines? only|define only|only defines?|only determines?|defines? (?:the )?(?:identity|face|hair|costume|clothing|appearance|species|anatomy|look)|only (?:its?|the) (?:identity|face|hair|costume|clothing|appearance|anatomy)|does not define|do not copy|not copy|do not take|not taken from|isolation|inherit(?:s|ed)? only|only inherit|ignores? (?:the |their )?(?:background|pose|lighting))/i;
const END_STATE_RE = /\b(?:ends? (?:on|with|at|in|holding|looking|facing)|ending (?:on|with|at|in|frame|state|image|pose)|final (?:frame|image|state|pose|expression|position)|ends by|and (?:holds?|settles?|stops?|freezes?) (?:on|at|in)|holds? (?:on|the) (?:final|last)? ?(?:frame|shot|image)|finished? (?:on|with)|leaves? (?:the frame|screen)|(?:stays?|remains?) (?:still|there|in place|low)|holds? (?:her|his|their|its) (?:breath|pose|gaze)|settles? (?:into|on|as)|to a stop)\b/i;

/** @returns {string[]} advisory warnings */
export function craftLint(shot) {
  const out = [];
  const prompt = String(shot?.prompt || '');
  if (!prompt.trim()) return out;
  if (shot.mode === 'ref2va' && !REF_ROLE_RE.test(prompt)) {
    out.push('参考职责未写清：逐张参考写明只继承什么、不继承什么（如 <Picture 1> defines only identity and clothing; framing, lighting and props are set by this shot）');
  }
  if (ATTACK_RE.test(prompt) && !RESULT_RE.test(prompt)) {
    out.push('动作只有攻击没有结果：每拍写清动作→应对/受击→可见结果（格挡/踉跄/后退/撞裂/倒地/脱手）');
  }
  const n = Array.isArray(shot.groupShots) ? shot.groupShots.length : 0;
  if (n > 1 && !END_STATE_RE.test(prompt)) {
    out.push('多镜组未见结束状态：每镜写清 last frame 的姿势/视线/手与道具/位置（供下一镜或接戏承接）');
  }
  return out;
}

export function craftLintAll(shots) {
  const out = [];
  for (const s of shots || []) for (const w of craftLint(s)) out.push({ id: s.id, warning: w });
  return out;
}
