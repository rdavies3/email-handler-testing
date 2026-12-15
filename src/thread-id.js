'use strict';

/**
 * Case thread id helpers.
 *
 * The handler finds an existing Case by looking for text of the form `ref:<token>:ref` in the
 * subject, the plain-text body or the HTML body (extractIdRefNew in CaseInboundEmailHandler).
 * Test cases therefore use the bare variable {{thread_id}}, which must always expand to the
 * COMPLETE reference, `ref:<token>:ref`, never to the inner token and never to the Case Id.
 */

/**
 * Turn the value of Case.Thread_Id__c (or an already complete reference) into the complete
 * `ref:<token>:ref` form that {{thread_id}} stands for.
 * @param {string|null|undefined} value - Case.Thread_Id__c as read from Salesforce
 * @returns {string|null} The complete reference, or null when there is no token
 */
function toThreadReference(value) {
  if (value === null || value === undefined) return null;
  let token = String(value).trim();
  if (token === '') return null;
  if (token.startsWith('ref:')) token = token.slice(4);
  if (token.endsWith(':ref')) token = token.slice(0, -4);
  if (token === '') return null;
  return `ref:${token}:ref`;
}

/**
 * Replace {{thread_id}} in a string with the complete reference.
 * @param {string} text - Text that may contain {{thread_id}}
 * @param {string|null|undefined} threadIdValue - Case.Thread_Id__c
 * @returns {string} The text with the variable replaced (unchanged when no thread id is known)
 */
function substituteThreadId(text, threadIdValue) {
  const ref = toThreadReference(threadIdValue);
  if (ref === null) return text;
  return String(text).replace(/\{\{thread_id\}\}/g, ref);
}

module.exports = { toThreadReference, substituteThreadId };
