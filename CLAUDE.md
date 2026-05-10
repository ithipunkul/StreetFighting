# Am i Fight? — Project Guide

## Overview

A browser-based 2-player fighting game inspired by Street Fighter. Player 1 is the human user; Player 2 is an AI bot that mirrors the full capability set of the human player.

## Game Structure

- Format: Best of 3 (BO3) rounds
- Opening screen: Game title `Am i Fight?` with a "Click to Play" button
- Match end: Display "Win" or "Lose" result screen

## Player Stats

Each player has three stats:

| Stat | Description |
|------|-------------|
| HP | Health points — depleted by attacks; reaching 0 ends the round |
| Stamina | Consumed by actions; regenerates over time |
| Ultimate Gauge | Charges during combat; enables Ultimate ability when full |

## Player Actions & Hotkeys (Player 1)

| Action | Key |
|--------|-----|
| Move Left | A |
| Move Right | D |
| Jump | W |
| Guard / Block | S (hold) |
| Light Attack | J |
| Heavy Attack | K |
| Dodge | L |
| Ultimate | U (when gauge is full) |

> Bot (Player 2) uses the same action set but controlled by AI logic.

## Bot AI Requirements

- Must be capable of performing every action available to the human player
- Should make reactive decisions (attack, guard, dodge, use ultimate when ready)
- Difficulty should feel fair but challenging

## Win Condition

- A round is won when the opponent's HP reaches 0
- The match is won by winning 2 out of 3 rounds
- After the match, the screen shows **"You Win"** or **"You Lose"**
