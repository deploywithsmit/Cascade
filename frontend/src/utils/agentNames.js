export const roles = {
  'civic-complaints': 'Civic',
  traffic: 'Traffic',
  distribution: 'Distribution',
  reuse: 'Reuse',
  water: 'Water',
  coordinator: 'Coordinator',
}

export const agentName = (id) => roles[id] ? roles[id] + ' Agentic AI' : id

// Preserve stored incident labels for API compatibility and plan detection.
export const planLabel = (text) => text
  ?.replace('Gemini agents', 'Cascade AI specialists')
  .replace('Gemini response plan', 'Coordinator Agentic AI response plan')
  .replace('Gemini plan', 'Coordinator Agentic AI plan')
  .replace('Gemini', 'Cascade Agentic AI')
