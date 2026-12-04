const BACKCHANNEL_REGEX =
  /^(ok|okay|yeah|yep|yes|no|nope|sure|right|got it|makes sense|i see|uh-huh|uh huh|mm-hmm|hmm|great|nice|cool|awesome|good|perfect|thank you|thanks|alright|all right|sounds good|fair enough|interesting|agreed|exactly)[.!?\s]*$/i;

const TRAILING_INCOMPLETE_REGEX =
  /(\b(and|or|but|so|because|that|which|who|where|when|while|if|about|with|for|to|of|in|on|at|from|like|uh|um|er)\s*$|[,;:\-—]\s*$|\.{3}\s*$)/i;

const QUESTION_OR_PROMPT_REGEX =
  /(\?|\b(what|what's|whats|how|how's|why|when|where|who|which|whose|can you|could you|would you|will you|do you|did you|have you|has|are you|is there|tell me|walk me through|talk me through|talk about|explain|describe|give me an example|share a time|share an example|how would you|what would you|design|implement|build|write a|compare|contrast|difference between|advantages|disadvantages|trade-?offs|thoughts on|experience with|familiar with|handle|approach|solve|debug|optimize)\b)/i;

export function looksIncomplete(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (trimmed.endsWith('?')) return false;
  return TRAILING_INCOMPLETE_REGEX.test(trimmed);
}

export function isInterviewerQuestion(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 6) return false;
  if (BACKCHANNEL_REGEX.test(trimmed)) return false;
  if (QUESTION_OR_PROMPT_REGEX.test(trimmed)) return true;
  // Longer multi-word interviewer statements (e.g. scenario setups) often expect a response
  const wordCount = trimmed.split(/\s+/).length;
  return wordCount >= 8;
}
