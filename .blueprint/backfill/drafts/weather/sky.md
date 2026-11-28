# weather/sky

## Purpose

The board's sky follows the team's weather (clear, partly cloudy, grey with canvas rain, dark storm with lightning, hazy fog; a sunset behind sign-in), easing from one sky to the next with browser chrome to match; rain loads only once the sky turns wet and stops under reduced motion. Each kind of weather has its icon and label.

## Requirements

### Requirement: Board sky shows the team's weather

The board SHALL show a sky for the shown team's weather: a clear sky with slow shafts of sunlight for sunny, more clouds with fainter sunlight for partly cloudy, a grey sky with falling rain for rain, a dark sky with rain and rare soft lightning for storm, and a hazy sky with drifting mist for fog.

- **Scenario: Storm sky turns text light** <!-- accepted -->
  - **WHEN** the shown team's weather is storm
  - **THEN** the sky is dark with darker clouds, rain falls faster and denser than for rain, lightning flickers now and then, and text sitting straight on the sky turns light while cards and controls keep their own colours
- **Scenario: Fog sky veils the clouds** <!-- accepted -->
  - **WHEN** the shown team's weather is fog
  - **THEN** the sky is hazy, mist drifts over the clouds, and there is no sunlight, rain or lightning
- **Scenario: No team shown means partly cloudy**
  - **WHEN** the board shows no team
  - **THEN** the sky is partly cloudy <!-- verify: is partly cloudy the right sky for a board with no team, or should it be something neutral? -->

### Requirement: Team sky is never away

The board's sky MUST NOT show away; a team whose weather were away SHALL get the fog sky.

- **Scenario: Away team gets fog**
  - **WHEN** the shown team's weather is away
  - **THEN** the board shows the fog sky <!-- verify: a team is not expected to be away; is fog the right fallback, or should this be impossible/reported? -->

### Requirement: Sky eases from one weather to the next

When the shown team's weather changes, the board SHALL ease from the old sky to the new one over about 1.6 seconds, the new sky fading in over the old so no third sky shows through mid-change.

- **Scenario: Rain turns to sun**
  - **GIVEN** the board shows a rain sky
  - **WHEN** the team's weather changes to sunny
  - **THEN** the grey sky fades into the clear one, the extra clouds and the rain fade out, and the sunlight fades in, all over about 1.6 seconds

### Requirement: Browser chrome matches the sky

The browser chrome colour and the page background behind overscroll SHALL match the top of the sky the page shows, from the first load and after every change of weather.

- **Scenario: First load matches the team's sky**
  - **GIVEN** a signed-in PM whose shown team is in a storm
  - **WHEN** the board loads
  - **THEN** the browser chrome and page background arrive already in the storm sky's colour, before any script runs
- **Scenario: Chrome follows a weather change**
  - **GIVEN** the board shows a partly cloudy sky
  - **WHEN** the team's weather changes to fog
  - **THEN** the browser chrome and page background change to the fog sky's colour
- **Scenario: Sign-in chrome is the sunset**
  - **WHEN** a visitor who is not signed in opens the page
  - **THEN** the browser chrome takes the sunset's purple and the page background a deeper night blue

### Requirement: Sunset behind sign-in

The sign-in page SHALL show a sunset sky, with twinkling stars and clouds lit from below, whatever any team's weather.

- **Scenario: Sign-in ignores weather**
  - **WHEN** a visitor opens the sign-in page
  - **THEN** they see the sunset sky with stars and every cloud, and no rain, lightning or mist

### Requirement: Rain loads only once the sky turns wet

The rain SHALL be fetched and start falling only once the board's sky is rain or storm; a dry sky MUST NOT fetch it. Until it arrives, or if it cannot be loaded, the grey sky shows without falling rain.

- **Scenario: Dry board never fetches rain**
  - **WHEN** the board opens and stays sunny, partly cloudy or fog
  - **THEN** the rain is never fetched
- **Scenario: Rain falls on through the fade**
  - **GIVEN** rain is falling
  - **WHEN** the sky turns dry
  - **THEN** the rain keeps falling while its layer fades out over about 1.6 seconds, then stops and leaves nothing drawn
- **Scenario: Turning wet again keeps the same rain**
  - **GIVEN** rain is fading out after the sky turned dry
  - **WHEN** the sky turns to storm before the fade ends
  - **THEN** the same rain carries on and builds to a storm, with new drops falling in from above rather than appearing at once
- **Scenario: Sky dries before the rain arrives**
  - **GIVEN** the sky turned rain and the rain is still loading
  - **WHEN** the sky turns dry before it arrives
  - **THEN** no rain starts
- **Scenario: Rain fails to load**
  - **WHEN** the rain cannot be fetched, say offline or after a new deploy replaced it
  - **THEN** the grey sky stays without falling rain and the failure is logged as "Couldn't load the rain: <error>" <!-- verify: is a silent grey sky with only a console log the right outcome when rain fails to load? -->

### Requirement: Reduced motion stills the sky

Under the reduced-motion preference the board's sky SHALL show no rain or lightning, MUST NOT fetch the rain, and SHALL stop rain already falling; clouds, mist and sunlight hold still.

- **Scenario: Reduced motion turned on mid-rain**
  - **GIVEN** rain is falling on the board
  - **WHEN** the viewer turns on reduced motion
  - **THEN** the rain stops and the sky stays grey, with clouds, mist and sunlight held where they are
- **Scenario: Stars still twinkle under reduced motion**
  - **GIVEN** the viewer prefers reduced motion
  - **WHEN** they open the sign-in page
  - **THEN** the clouds hold still but the stars still twinkle, since nothing moves <!-- verify: keep the star twinkle on under reduced motion? -->

### Requirement: Each weather has its icon and label

Each kind of weather SHALL have its own icon read out by its label: "Sunny" for sunny, "Partly cloudy" for cloudy, "Rain", "Storm", "Fog", and "Away" with a moon and stars for someone away.

- **Scenario: Away shows the moon**
  - **WHEN** a person's weather is away
  - **THEN** their icon is a crescent moon with sparkles, read out as "Away"
- **Scenario: Icon moves only under a hovering mouse**
  - **WHEN** a viewer with a mouse hovers a weather icon, without reduced motion
  - **THEN** it moves gently (sun turns, rain falls, bolt flickers, mist drifts) and settles when the pointer leaves, while a tap on a touch screen starts no motion <!-- verify: keep hover motion on icons the PM may hover all day? -->
