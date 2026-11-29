# FlowSense: AI for smoother, safer cities

## What is FlowSense?
- FlowSense is a computer program that watches traffic on a city map and uses AI to help traffic move better.
- It shows which roads are clear, which are getting busy and which are jammed, as it happens.
- It warns about traffic jams *before* they happen, so people have time to act.
- It suggests other roads drivers can take to avoid a jam, and shows how many minutes they would save.
- It can control traffic signals so busy roads get more green-light time.
- It was made for our school theme, **"AI for Better Life"**.

## How it was made
- The whole project was built with **Claude Code**, an AI assistant that helps write computer programs.
- The map comes from **OpenStreetMap**, a free online map made by volunteers around the world.
- The background map loads from the internet, so you need internet to see it.

## Why Hyderabad?
- We chose Hyderabad because it is a big, busy Indian city where traffic jams are part of daily life.
- We focused on the area around **Hussain Sagar lake**, one of the best-known parts of the city.
- The area has famous roads like **Tank Bund Road**, **Necklace Road**, **Raj Bhavan Road** and **NTR Marg**.
- It has well-known junctions like **Khairatabad, Panjagutta, Ameerpet, Begumpet, Paradise Circle, Lakdikapul and Liberty**.
- The lake sits in the middle, so cars have to go around it. This makes it a good place to show how a jam on one road affects the others.
- The roads on our map follow the real roads closely, but not perfectly.

## What it does *not* cover
- FlowSense does not cover all of Hyderabad, and it does not cover other cities.
- It shows only a small part of one city (14 roads and 9 junctions) as a demonstration.
- The cars are not real. They are **simulated**: the computer creates pretend cars that behave like real traffic.
- The same idea could later be grown to cover a whole city, or many cities.

## What you see on the screen
- **Coloured roads:** green means smooth, orange means busy, and red means jammed.
- **Moving dots:** white dots are cars, yellow squares are buses, and flashing red dots are ambulances.
- **Teal dots** are drivers who use the FlowSense app. They follow its advice.
- Cars keep to the **left side of the road**, just like in India.
- **A clock** in the corner shows the pretend time of day. Traffic gets heavier in the morning and evening, like in real life.
- **The right-hand panel** shows the number of cars, the average speed, how many roads are jammed, and a list of all warnings.
- **Clicking any road** shows how many cars are on it, how full it is, how fast cars are moving, and a small graph of the last few minutes.

## AI feature 1: predicting traffic jams
- Every couple of seconds, FlowSense checks how full each road is.
- It looks at whether the road has been getting fuller over the last two minutes.
- If the road keeps filling up at that speed, FlowSense works out when it will become jammed.
- If a jam is coming within about two minutes, it shows a **purple early warning**.
- Traffic police and drivers get time to act *before* the jam forms, instead of after.
- On the graph, the prediction appears as a **dashed purple line** that points into the future.

## AI feature 2: suggesting another route
- FlowSense treats the city like a puzzle of connected roads.
- For every road, it works out how long it takes to drive *right now*, not just how long the road is.
- When a road turns red, it looks for the fastest way around the jam.
- The new route appears as a **moving blue dashed line**, with a message like "saves about 4 minutes".
- Drivers using the app (the teal dots) really do switch to the new road, and you can watch the jam get smaller.
- For example, when Tank Bund Road jams, FlowSense sends drivers along **Lower Tank Bund Road past Indira Park**.

## AI feature 3: smart traffic signals
- A normal signal gives every road the same green time, even when nobody is waiting.
- A smart signal counts the cars waiting on each road.
- The road with the longest queue gets the green light first, and for longer.
- Empty roads are skipped, so nobody waits at a red light for no reason.
- Every road still gets its turn, so no road is ignored forever.
- There is an ON/OFF switch, so you can compare the two. With smart signals on, the number of cars stuck at red lights drops by more than half.

## Warnings and alerts
- A road is marked "jammed" only if it stays more than three-quarters full for a few seconds. This stops false alarms.
- When that happens, a message pops up, a **pulsing red marker** appears on the road, and the alert is added to the list.
- When traffic clears, the alert automatically changes to **"resolved"** and a green message appears.
- Junctions show a **pulsing red ring** when traffic backs up into them.

## The buttons
- **Rush Hour** makes three times as many cars appear, like office time in the morning.
- **Accident on Tank Bund Road** pretends there's a crash. The road can then carry far fewer cars, and a 🚧 sign appears.
- **Clear Accident** removes the crash.
- **Reset** starts everything again from the beginning.
- **Play, pause and speed** (1x, 2x, 4x) let you slow down or speed up the action.
- **Demo Mode** plays a 1½-minute story automatically. Rush hour starts, the AI warns about a jam, the road turns red, a new route is suggested, drivers switch, traffic eases, and the alert is resolved.
- **How the AI works** opens a simple explanation of the three AI features.

## Why this helps people (AI for Better Life)
- **Less time wasted:** people reach school, work and home faster.
- **Cleaner air:** fewer cars waiting with engines running means less pollution.
- **Less fuel used:** families save money and the planet saves resources.
- **Safer roads:** fewer jams mean less stress and fewer accidents.
- **Faster emergencies:** ambulances get through more easily.
- **Smarter police work:** traffic police can see problems coming and act early.

## What could come next
- Using **real traffic cameras** to count real cars instead of pretend ones.
- Covering **the whole of Hyderabad**, and then other cities.
- Sending warnings and better routes **straight to people's phones**.
- **Green corridors** that turn signals green ahead of an ambulance.
- Making predictions smarter by learning from weather, festivals, holidays and cricket matches.
