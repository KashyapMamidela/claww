# CLAWW review charter

Lenses, not rules. They are here to widen thinking, never to box it in. Every plan, build and review looks through them, and then goes beyond them.

## The goal behind every change

CLAWW is a startup. People must **want to open it again tomorrow**. A change is good when a real person, in a real moment, gets it in two seconds with one hand, and leaves a little better off. Passing tests and nice screenshots are proxies; real use is the measure.

## Who we build for (personas)

| Persona | Reality |
|---|---|
| **Hostel student** (19, budget ₹150 a day, mess food, phone on 20 % battery) | logs in 5 seconds or not at all; no kitchen; eats what the mess serves |
| **Gym regular** (24, 1-3 years training, tracks protein) | wants numbers fast, hates being slowed down, compares with other apps |
| **Beginner woman** (30+, home workouts, little time) | needs plain words, safety, no jargon, no judgement |
| **45+ with knee pain** | needs safety first, large text, reassurance, a coach's tone |
| **Mess or office eater** | food decided by others; portions vary; logging must forgive |

The owner is the first real user (his own account) until the next APK; then 5 outside users weekly.

## The moments (spec section 5)

First run · morning · workout · a meal · evening close · weekly review. For every change ask: **which moment, which persona, how many taps, how many seconds, what do they read?**

## Before building anything that changes the UI

1. **Research first.** Look at how the best apps solve the same job: Mobbin (connector available), Dribbble, Pinterest, Awwwards, Apple Design Awards, Google's own apps (Fit, Photos, YouTube, Chrome), and category leaders (MacroFactor, Fitbod, Strong, HealthifyMe, Cronometer, MyFitnessPal). Note what they do, what fails, and what we can do better for Indian users.
2. **Show a mockup to the owner** (an image or a quick HTML page) and wait for his OK. Nothing new on screen reaches the phone unseen.
3. Then plan, then build.

## Every review covers four things

1. **Works:** tests, typecheck, CI, and on the phone, not only in code.
2. **Looks and feels right:** screenshots of every changed screen and state (normal, loading, empty, offline, error); spacing, wording, colour and controls the same as the rest of the app for the same job (one stepper, one action colour per area, one word per idea).
3. **Fits real life:** walk at least two personas through the moment. Indian food, Indian units, low-end phones, patchy network, one hand, sunlight.
4. **Could be better:** at least one idea that would make it delightful, not just correct, and one risk nobody asked about.

## How we work (roles)

- **Owner (CEO):** ideas, taste, decisions, the first real user. Says yes to anything outward or irreversible.
- **Opus (CTO, chief designer):** research, plans, design, reviews, reality checks; says so when an idea is weak, with reasons.
- **Sonnet (builder):** builds from plans, test first, reports honestly.

## Every builder report contains

- Each item the prompt asked for, with done / not done / why. Nothing silently dropped.
- Tests, typecheck, CI status.
- The **app tour**: the same fixed walkthrough of key screens on the phone, saved to `C:\College\claww\shots\<plan>\tour\`, so before/after can be compared.
- What was not checked, and every judgement call ("ruling") with its cost if wrong.

## What we are not sure about

Write it down. Doubt is useful; hidden doubt is expensive.
