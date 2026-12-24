const endpoint = 'https://api.openai.com/v1/responses';

/** Ask the text model for JSON that follows a schema. Throws on any failure. */
export async function askForJson({ name, schema, instructions, input, apiKey, model = process.env.OPENAI_MODEL || 'gpt-6-luna', fetcher = fetch }) {
  const response = await fetcher(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      instructions,
      input: JSON.stringify(input),
      text: { format: { type: 'json_schema', name, strict: true, schema } },
      max_output_tokens: 1_500,
      store: false
    }),
    signal: AbortSignal.timeout(45_000)
  });
  if (!response.ok) throw new Error(`the text model returned ${response.status}`);
  const payload = await response.json();
  const text = payload.output
    ?.flatMap((item) => (item.type === 'message' ? item.content ?? [] : []))
    .filter((item) => item.type === 'output_text')
    .map((item) => item.text)
    .join('');
  return JSON.parse(text);
}

/** Tidy a line from the model, or undefined when it is missing or a bad length. */
export function cleanLine(value, { minimum, maximum }) {
  const text = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  return text.length >= minimum && text.length <= maximum ? text : undefined;
}
