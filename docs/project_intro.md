CLAUDE PLEASE DO NOT BOTHER READING THIS FILE! THANK YOU.

# event_planner
Help finding events or activities for you and friends -- or mutual friends -- to attend


## Project overview
This application facilitates friends going to events together, organizing events with each other, or discovering events other friends are interested in. Also, it allows people to connect to friends of friends via various events that occur in their city, with potential dating implications. Please see PRD.md for more info.


## Target users
This app is for groups of friends that live in big cities with a lot of events going on. It helps them discover events and attend them together. Additionally, this app is for people looking to meet friends of friends via events occurring in their area.

## Core features
- Friend mode: Shared calendar with friends to see what people are up to over the next X days
    - facilitates doing things together
    - See what events your friends are interested in
- Discover mode: discover events in your area
- Friend of friend mode ("Dating mode"):
   - See what events your friends of friends are interested in
   - Advertise events you're interested in to friends of friends
   - Give your friends the option to allowlist you to their network before allowing you to connect with their friends
- Account profile: short bio and one profile picture


## Non-goals (optional but useful)
This is not meant to be a dating app with profiles and swiping and messaging between potential mates you don't know. At least as of now, there shouldn't need to be any messaging anywhere in the app.


## Tech stack preferences
- Expo (Expo Router; one universal codebase → iOS + Android + Web). Migrated from Next.js in the 2026-08-26 cutover.
- Supabase (handles database, auth, real-time, and storage all in one)
- Vercel (hosts the Expo Web build)


## My background
Studied Computer Science in college and have worked as a software engineer at tech companies for the past 6 years.


## Success criteria
A web app that I can show my friends. It's fine if it's just a MVP for now. My friends can sign up and view events and see how the connections would work.
