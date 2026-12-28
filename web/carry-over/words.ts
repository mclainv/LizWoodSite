// What the old site has only as pictures or not at all, read off by eye:
// Project names, the words of each Description, what each Label opens, and what
// each picture shows. Paths are those under lizwood-client/public.

const INSTAGRAM = 'https://www.instagram.com/llizwood/'
const LINKEDIN = 'https://www.linkedin.com/in/llizwood/'

const CAPSTONE =
  'Fashion Institute of Technology Fabric Styling capstone. Art direction/styling: Liz Wood, Laila Katz, & Phoebe Frasier, ' +
  'photographer: Macey Keung, talent: Jenevieve Schlenz, Meredith Fry, & Sarai Ferman Flores, gaffer: Danny Alvarado, ' +
  'breastplate courtesy of Marissa Self, chainmail courtesy of Revival Maile.'

/** Every Project, by its folder: its name and the words of its Description. */
export const projects: Record<string, { name: string; description: string }> = {
  'concepts/man-skirts': {
    name: 'Man Skirts',
    description:
      'Man Skirts: streetwear trend concept covering men wearing feminine silhouettes & gender fluid fashion. ' +
      'Final layout includes original photos, styling, graphics, & an original plaid print.',
  },
  'concepts/paint-it-black': {
    name: 'Paint It Black',
    description:
      'Paint It Black: NYC inspired lifestyle & fashion zine comprised of original photographs, artwork, & graphic design elements.',
  },
  'concepts/pretty-on-the-inside': {
    name: 'Pretty on the Inside',
    description:
      "Pretty on the Inside: handmade mixed media book exploring visual language of the 70's punk movement & its roll over to " +
      'other alternative genres, leading up to 3 fashion silhouettes inspired by prevailing aesthetic themes.',
  },
  'fineart/boys-with-hoops': { name: 'Boys with Hoops', description: 'Boys with Hoops: pen & ink sketch' },
  'fineart/eyes-without-a-face': {
    name: 'Eyes Without a Face',
    description: 'Eyes Without a Face: makeup art, photography, digital collage.',
  },
  'fineart/figure-study': { name: 'Figure Study', description: 'Figure Study: gouache on paper' },
  'fineart/friends-who-skate': {
    name: 'Friends Who Skate',
    description: 'Friends Who Skate: black & white texture collage depicting an original photograph.',
  },
  'fineart/organ-installation': {
    name: 'Organ Installation',
    description:
      'Interactive A/V installation created using a vintage Wurlitzer organ, Arduino micro-controller, and code based animation. ' +
      'Users can turn a dial on the organ to twist & manipulate the animation on the screen, providing an experience that fuses ' +
      'music, art, & technology. Music courtesy of Nathan J. Smith.',
  },
  'fineart/strange-brew': {
    name: 'Strange Brew',
    description: 'Strange Brew: 4 screen hand-drawn design printed on cotton fabric.',
  },
  'fineart/sun-queen': { name: 'Sun Queen', description: 'Sun Queen: oil painting' },
  'music/amyl-and-the-sniffers-merch': {
    name: 'Amyl and the Sniffers Merch',
    description:
      'Merch design concepts for the band Amyl and the Sniffers (not actually affiliated with Amyl and the Sniffers)',
  },
  'music/band-styling': {
    name: 'Band Styling',
    description:
      'Bittersweethearts styled for a performance at historic Los Angeles venue, The Mint. Garments pulled from Leatheracci. ' +
      'Photographer: Jack Lue',
  },
  'music/empty-campaign': {
    name: 'Empty Campaign',
    description: 'Wardrobe styling for the Bittersweethearts “Empty” campaign. Photographer: Scotty Wise',
  },
  'music/hole-merch': {
    name: 'Hole Merch',
    description: 'Merch design concepts for the band Hole. (Not actually affiliated with Hole)',
  },
  'music/running-on-empty-poster': {
    name: 'Running on Empty Poster',
    description: 'Poster design concept for the Bittersweethearts “Running on Empty” 2023 Westcoast/Canada tour.',
  },
  'music/television-merch': {
    name: 'Television Merch',
    description: 'Merch design concepts for the band Television. (Not actually affiliated with Television)',
  },
  'production/capstone-location-shoot': { name: 'Capstone Location Shoot', description: CAPSTONE },
  'production/capstone-studio-shoot': { name: 'Capstone Studio Shoot', description: CAPSTONE },
  "production/cassidy's-dreamland": {
    name: 'Cassidy’s Dreamland',
    description:
      'Producer/art director: Liz Wood, co-producer/location: Catie Parisi, photographer: Elsie Dombek, ' +
      'fashion/talent: Cassidy Donaho, lighting: Dylan T. Mannarino, assist: Michael Dolan & Kate Park',
  },
  'production/homage-to-new-york': {
    name: 'Homage to New York',
    description:
      'Producer: Liz Wood, fashion: Nathaniel Samuel, photographer: Macey Keung, lighting: Dylan T. Mannarino, ' +
      'HMUA/fashion assist: Catie Parisi',
  },
  'production/problem-child': {
    name: 'Problem Child',
    description:
      'Fabric Styling BFA project. Styling: Liz Wood, photography: Isaac Wheatley, Adriana Giannitelli, & Aaliyah Pierce. ' +
      'Editing: Liz Wood',
  },
}

/**
 * The Labels, and the address each opens. Lettering that captions nothing
 * beside it ("Styling"), or names the Board it is on, is not here: it stays a
 * plain Fixture.
 */
export const labels: Record<string, string> = {
  'home assets/concepts.png': '/concepts',
  'home assets/fineart.png': '/fineart',
  'home assets/music.png': '/music',
  'home assets/production.png': '/production',
  'music music/television-merch-design.png': '/music/television-merch',
  'music music/band-styling.png': '/music/band-styling',
  'music music/empty-campaign.png': '/music/empty-campaign',
  'music music/running-on-empty-poster.png': '/music/running-on-empty-poster',
  'music music/hole-merch-design.png': '/music/hole-merch',
  'music music/amyl-and-the-sniffers-merch-design.png': '/music/amyl-and-the-sniffers-merch',
  'concepts conceptdevelopment/paint-it-black.png': '/concepts/paint-it-black',
  'concepts conceptdevelopment/man-skirts.png': '/concepts/man-skirts',
  'concepts conceptdevelopment/pretty-on-the-inside.png': '/concepts/pretty-on-the-inside',
  'production production/capstone-location-shoot.png': '/production/capstone-location-shoot',
  'production production/capstone-studio-shoot.png': '/production/capstone-studio-shoot',
  "production production/cassidy's-dreamland.png": "/production/cassidy's-dreamland",
  'production production/homage-to-new-york.png': '/production/homage-to-new-york',
  'production production/problem-child.png': '/production/problem-child',
  // On Fine art most Labels name a medium. The Descriptions say which Project is in it.
  'fineart fineart/figure-study.png': '/fineart/figure-study',
  'fineart fineart/oil-painting.png': '/fineart/sun-queen',
  'fineart fineart/av-installation.png': '/fineart/organ-installation',
  'fineart fineart/silkscreened-cotton.png': '/fineart/strange-brew',
  'fineart fineart/photo-collage.png': '/fineart/eyes-without-a-face',
  // Arrows run from "Photocollage/drawing" to Friends Who Skate and to Boys with Hoops. A Label opens one.
  'fineart fineart/photocollage-drawing.png': '/fineart/friends-who-skate',
}

/** Links the old site had in its code, and the one it had wrong. */
export const otherLinks: Record<string, string> = {
  'home home/liz-print.png': '/about',
  'home socials/insta.png': INSTAGRAM,
  'home socials/linkedin.png': LINKEDIN,
  'about about/liz-signed-polaroid.jpg': INSTAGRAM,
  'concepts conceptdevelopment/man-skirt-plaid-design.jpg': '/concepts/man-skirts',
}

/** What each picture shows, or the words lettered on it. Identical files share one entry. */
export const pictures: Record<string, string> = {
  // Lettering
  'assets/concepts.png': 'Concept Development',
  'assets/fineart.png': 'Fine Art',
  'fineart/fine-art.png': 'Fine Art',
  'assets/music.png': 'Music',
  'assets/production.png': 'Production',
  'assets/artistdev.png': 'Artist Development',
  'production/styling.png': 'Styling',
  'production/artdirection.png': 'Art Direction',
  'music/television-merch-design.png': 'Television Merch Design',
  'music/band-styling.png': 'Band Styling',
  'music/empty-campaign.png': 'Empty Campaign',
  'music/running-on-empty-poster.png': 'Running on Empty Poster',
  'music/hole-merch-design.png': 'Hole Merch Design',
  'music/amyl-and-the-sniffers-merch-design.png': 'Amyl & the Sniffers Merch Design',
  'conceptdevelopment/paint-it-black.png': '“Paint It Black”',
  'conceptdevelopment/man-skirts.png': 'Man Skirts',
  'conceptdevelopment/pretty-on-the-inside.png': '“Pretty on the Inside”',
  'production/capstone-location-shoot.png': 'Capstone Location Shoot',
  'production/capstone-studio-shoot.png': 'Capstone Studio Shoot',
  "production/cassidy's-dreamland.png": 'Cassidy’s Dreamland',
  'production/homage-to-new-york.png': '“Homage to New York”',
  'production/problem-child.png': 'Problem Child',
  'fineart/figure-study.png': 'Figure Study',
  'fineart/photo-collage.png': 'Photo Collage',
  'fineart/photocollage-drawing.png': 'Photocollage/Drawing',
  'fineart/oil-painting.png': 'Oil Painting',
  'fineart/av-installation.png': 'A/V Installation',
  'fineart/silkscreened-cotton.png': 'Silkscreened Cotton',
  // Home and About
  'home/liz-print.png': 'Liz Wood, one hand held out',
  'socials/insta.png': 'Instagram',
  'socials/linkedin.png': 'LinkedIn',
  'socials/new-york.png': 'New York, NY',
  'home/speech-bubble-introduction-welcome-to-my-site.png':
    'Welcome to my website! Let’s get creative! Drag & drop the pieces on this page to make your own moodboard. ' +
    'Click the top center logo to reset your work!!!',
  'about/my-name-is-liz-wood-paragraph.png':
    'My name is Liz Wood; I am an artist of many mediums. My practice exists as an exploration of art, music, & fashion as ' +
    'what I consider to be the pillars of expression & my work revolves around themes of youth, subculture, & introspection.',
  'about/after-a-childhood-spent-moving-around-the-us-paragraph.png':
    'After a childhood spent moving around the U.S., I began my career in San Diego’s D.I.Y. scene. Displaying fine art, ' +
    'selling wearables, and coordinating creative events is where I became obsessed with the idea of creativity as a shared ' +
    'language. I thrived in a space where musicians, artists, photographers, designers, & writers joined forces to form ' +
    'spaces & projects that transcended norms & nurtured a sense of community.',
  'about/after-this-i-spent-2-years-studying-intermedia-art-paragraph.png':
    'After this I spent 2 years studying Intermedia Art at Pacific Northwest College of Art where I refined my skills & ' +
    'techniques while aspiring to create inventive works that fused different media & methodologies. Over the last 4 years I ' +
    'have continued my interdisciplinary practice at the Fashion Institute of Technology where I have embraced my love for ' +
    'conceptualizing & learned to use outlets like art direction & styling to bring thoroughly researched ideas to life.',
  'about/operating-from-the-belief-that-paragraph.png':
    'Operating from the belief that all artists can learn from each other’s mediums, I aspire to be a vessel for this fusion ' +
    'of expression.',
  'about/fair-use-disclaimer.png':
    'P.S. Not all images seen in projects belong to me. They are strictly used for academic purposes. Contact for crediting ' +
    'or removal.',
  'about/liz-wood-signature.png': 'xo, Liz Wood',
  'about/liz-signed-polaroid.jpg': 'Signed Polaroid of Liz Wood',
  // Music
  'home/candy-hearts.png': 'Black tank top printed with candy hearts',
  'music/hearts-tanktop.png': 'Black tank top printed with candy hearts',
  'projects/music/hole-merch/1hearts-tanktop.png': 'Black tank top printed with candy hearts',
  'music/shirt-heart.png': 'White T-shirt with a heart of lace around the word “Hole”',
  'projects/music/hole-merch/3shirt-heart.png': 'White T-shirt with a heart of lace around the word “Hole”',
  'music/baby-tee.png': 'White baby tee that says “Miss World” in purple',
  'projects/music/hole-merch/4baby-tee.png': 'White baby tee that says “Miss World” in purple',
  'home/slots.png': 'White T-shirt with a slot machine that says “Amyl and the Sniffers”',
  'music/shirt-casino.png': 'White T-shirt with a slot machine that says “Amyl and the Sniffers”',
  'music/tanktop.png': 'White tank top with faces on a black spiral under “Amyl & the Sniffers”',
  'music/shirt-television.png': 'Washed black T-shirt with a band on an old television set, above the word “Television”',
  'music/shirt-television-butterfly.png': 'Cream T-shirt with a black butterfly above the word “Television”',
  'home/band-group.png': 'Four band members shoulder to shoulder in front of a white house',
  'music/band-portrait.png': 'Four band members shoulder to shoulder in front of a white house',
  'music/band-car.png': 'Four band members posing by a white off-road car in a driveway',
  'music/band-singers.png': 'Two singers at their microphones under red stage lights',
  'music/singer-portrait.png': 'Singer on stage in a checkered dress',
  'music/band-guitarist.png': 'Guitarist on stage in a patched denim jacket',
  'projects/music/band-styling/5band-bass.png': 'Bassist laughing on stage in a black leather jacket',
  'music/poster.png': 'Pink tour poster with a heart-shaped cake, the band standing on top, and a list of dates',
  // Concept development
  'home/lettering.png': 'Cut-out letters on black: “Let’s face it… whose never wanted to be a rockstar”',
  'home/staircase.png': 'Black and white photo of a woman in black sitting on stone steps',
  'conceptdevelopment/stoop.png': 'Black and white photo of a woman in black sitting on stone steps',
  'conceptdevelopment/paint-black.png': '“Paint It Black” in dripping black paint above the shadow of a head',
  'conceptdevelopment/hand-photo.png': 'Black and white collage of photos with an open hand and the word “Enigma”',
  'conceptdevelopment/big-collage.png': 'Wall of overlapping black and white photos',
  'conceptdevelopment/chair-and-dog-collage.png':
    'Black and white photos of a woman in a chair with a dog, surrounded by handwriting',
  'conceptdevelopment/new-yorkers-question.png': 'White lettering on black: “How come New Yorkers wear so much black??????”',
  'conceptdevelopment/boardwalk.png':
    'Woman in a black hat on a boardwalk by the river, under the words “To stand out or blend in. To intimidate or invite. ' +
    'The truth is only known to the individual.”',
  'conceptdevelopment/man-skirt-cover.jpg': 'Cover: a man in a blue jacket and a patterned skirt beside “The Man Skirt Movement”',
  'conceptdevelopment/man-skirt-collage.jpg': 'Collage of black and white street photos of someone in a skirt and sneakers',
  'conceptdevelopment/man-skirt-graphic.jpg': 'Two people in black skirts, hand in hand, above “Say no to toxic masculinity!”',
  'conceptdevelopment/man-skirt-plaid-design.jpg': 'Man in a red plaid skirt beside a swatch of the plaid',
  'conceptdevelopment/scrapbook-cover.png': 'Denim book cover with “Pretty on the Inside” in cut-out letters',
  'conceptdevelopment/scrapbook-page-lettering.png':
    'Open book: gig flyers on the left, “Let’s face it… whose never wanted to be a rockstar” on the right',
  'conceptdevelopment/scrapbook-split-pages.png': 'Open book filled with band photos, flyers and handwriting',
  'conceptdevelopment/scrapbook-full-page.png': 'Book page of outfits and handwritten notes beside strips of fabric',
  'conceptdevelopment/scrapbook-end.png': 'Open book: band buttons and patches on the left, three drawn outfits on the right',
  // Production
  'home/polaroid.png': 'Polaroid of four people in black sitting close together on the floor',
  'home/black.png': 'Dark photo of a woman holding out a wide black cape',
  'projects/production/homage-to-new-york/cape.jpg': 'Dark photo of a woman seen from behind in a black cape',
  'home/rabbit.png': 'Legs in lilac tights among pink and white wool on the grass',
  'production/fluevogs.jpg': 'Legs in lilac tights among pink and white wool on the grass',
  'production/tree.jpg': 'Woman in a white dress crawling to a glowing hollow in a tree, among colored wool',
  'production/tree-standing.jpeg': 'Woman in a white dress by a tree at night, holding up a flower',
  'production/clam.jpeg': 'Woman in a flowing pink dress inside a giant pink shell',
  'production/pole.jpg': 'Three women in chainmail headpieces around a street pole at night',
  'production/frolic.jpg': 'Person walking away down a city street at night, a target on the back of their jacket',
  'production/stoop.jpg': 'Three women in black and chains on the steps of a house',
  'production/band.jpg': 'Three women in black and chains crouching together in a studio',
  'production/gen.jpg': 'Black and white photo of a woman crouching in platform shoes',
  'production/sarai.jpg': 'Black and white photo of a woman on her hands and knees, a bag over one arm',
  'production/running.jpg': 'Black and white photo of a black gown sweeping past a stone building',
  'production/vogue.png': 'Black and white photo of a woman in a full black gown beside stone columns',
  'production/fun.png': 'Woman with a black beaded bag against a blue sky',
  'production/gate.png': 'Woman in a polka dot dress leaning from a metal gate',
  'production/scrapbook.png': '“Problem Child” collage of cut-out photos, gems and smiley faces',
  // Fine art
  'home/eyes.png': 'Grid of nine close-ups of eyes in bright makeup',
  'fineart/eyes-without-a-face.jpg': 'Grid of nine close-ups of eyes in bright makeup',
  'home/skateboard.png': 'Black and white collage of two pairs of legs on a skateboard',
  'fineart/skateboard.jpg': 'Black and white collage of two pairs of legs on a skateboard',
  'fineart/figure-study.jpg': 'Fifteen small painted figures in three rows',
  'fineart/install.png': 'Person at an organ in the dark, a screen of swirling color above it',
  'fineart/screen-printing.jpg': 'Red and gold floral pattern on white cotton',
  'fineart/sun-queen.jpg': 'Bright painting of a face like a sun, with green eyes',
  'fineart/boys-with-hoops.jpg': 'Colorful drawing of faces, two of them wearing hoop earrings',
  'projects/fineart/organ-installation/my_spiral.mp4': 'Video of the organ and its swirling animation',
}
