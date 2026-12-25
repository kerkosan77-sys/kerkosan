import type { GameSignals, Measure, Profile, Topic, TopicSignal, TopicStat, TopicStatus, TrainingState } from './types'

/**
 * The player profile: the signals of the latest games put together into one score per topic, with
 * the habits behind the mistakes and what they cost. Older games drop out, so the profile follows
 * how the user plays now.
 */

/** Games the profile looks at. */
export const PROFILE_GAMES = 20
/** Mistakes kept per topic as examples for the lessons. */
const MAX_SPOTS = 12
/** Games needed on each side of the middle to say whether a topic is getting better. */
const TREND_GAMES = 6

export const GOOD = 75
export const WEAK = 50

const statusOf = (score: number): TopicStatus => (score >= GOOD ? 'good' : score >= WEAK ? 'mid' : 'weak')

const add = (sum: TopicSignal, signal: TopicSignal | undefined): TopicSignal => {
  if (!signal) return sum
  sum.chances += signal.chances
  sum.missed += signal.missed
  sum.cost += signal.cost
  for (const [habit, count] of Object.entries(signal.habits)) sum.habits[habit] = (sum.habits[habit] ?? 0) + count
  return sum
}

const total = (games: GameSignals[], topic: string): TopicSignal =>
  games.reduce((sum, game) => add(sum, game.topics[topic]), { chances: 0, missed: 0, cost: 0, habits: {} })

/** 0-100 from what the games say, or null when they say too little. */
export function scoreOf(measure: Measure, signal: Pick<TopicSignal, 'chances' | 'missed'>): number | null {
  if (signal.chances < measure.enough) return null
  if (measure.kind === 'rate') {
    const rate = (signal.missed / signal.chances) * measure.per
    return Math.round(100 * Math.exp(-rate / measure.scale))
  }
  // One imagined chance, half used, keeps three out of three from being called perfect.
  return Math.round(100 * ((signal.chances - signal.missed + 0.5) / (signal.chances + 1)) ** (measure.strict ?? 1))
}

/** Whether a topic is a weakness in the games since `since` alone (false while they say too little). */
export function weakSince(topic: Topic, signals: GameSignals[], since: number): boolean {
  const score = scoreOf(topic.measure, total(signals.filter((game) => game.at > since).slice(0, PROFILE_GAMES), topic.id))
  return score !== null && score < WEAK
}

/** `signals` of the user's games, newest first. */
export function buildProfile(topics: Topic[], signals: GameSignals[], test?: TrainingState['test']): Profile {
  const games = signals.slice(0, PROFILE_GAMES)
  return {
    games: games.length,
    moves: games.reduce((sum, game) => sum + game.moves, 0),
    topics: topics.map((topic) => topicStat(topic, games, test)),
  }
}

function topicStat(topic: Topic, games: GameSignals[], test: TrainingState['test']): TopicStat {
  const sum = total(games, topic.id)
  let score = scoreOf(topic.measure, sum)
  let fromTest = false
  const tested = test?.topics[topic.id]
  // The test fills in for what the games do not show yet.
  if (score === null && tested && tested.total > 0) {
    score = Math.round((100 * (tested.right + 0.25)) / (tested.total + 0.5))
    fromTest = true
  }
  const spots = games
    .flatMap((game) => game.spots.filter((spot) => spot.topic === topic.id).map((spot) => ({ ...spot, gameId: game.gameId, at: game.at })))
    .slice(0, MAX_SPOTS)
  return {
    id: topic.id,
    score,
    status: score === null ? 'unknown' : statusOf(score),
    chances: sum.chances,
    missed: sum.missed,
    perGame: games.length > 0 ? sum.missed / games.length : 0,
    impact: games.length > 0 ? sum.cost / games.length : 0,
    habits: Object.entries(sum.habits)
      .map(([id, count]) => ({ id, count }))
      .sort((a, b) => b.count - a.count),
    spots,
    trend: trendOf(topic, games),
    ...(fromTest ? { fromTest } : {}),
  }
}

/** The latest games against the ones before them: how many points the score went up or down. */
function trendOf(topic: Topic, games: GameSignals[]): number | null {
  if (games.length < TREND_GAMES * 2) return null
  const half = Math.min(8, Math.floor(games.length / 2))
  const easy = { ...topic.measure, enough: topic.measure.enough / 2 }
  const now = scoreOf(easy, total(games.slice(0, half), topic.id))
  const then = scoreOf(easy, total(games.slice(half, half * 2), topic.id))
  return now === null || then === null ? null : now - then
}

export const statFor = (profile: Profile, topic: string): TopicStat | undefined => profile.topics.find((stat) => stat.id === topic)
