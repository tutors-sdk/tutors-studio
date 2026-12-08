Feature: Course details and card pictures
  As a lecturer making the course my own
  I want to set its title, credits and dates, and choose the picture on each card
  So that students see my course, not the template's

  Scenarios drive the headless `details` and `picture` commands over an in-memory course. Each change is a
  plan applied as accepted (ADR 0004); a replaced picture goes to the bin (ADR 0032). Studio shows text and
  markdown only, so a picture is named, never drawn.

  @stu-0104 @ears-event
  Rule: When a lecturer changes the course's title or credits, the Studio shall show a plan that rewrites only the course page's title line and the credits line in properties.yaml.

    Scenario: A new title and credits
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer sets the details 'title=Web Development 2|credits=Leigh Griffin'
      Then the command shall print 'Done: Change the course details: call the course "Web Development 2", credit it to Leigh Griffin.'
      And "course.md" shall read "# Web Development 2\n\nWelcome.\n"
      And the properties shall read "icon:\n  type: fluent-color:book-open-lightbulb-24\ncredits: Leigh Griffin\n"

    Scenario: Nothing different
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer sets the details 'credits=Leigh'
      Then the command shall print "That is already how the course is."
      And the course shall be as it was

  @stu-0105 @ears-event
  Rule: When a lecturer gives the course a start date, the Studio shall show a plan that writes a calendar dating each week of the course from that day.

    Scenario: Teaching starts on 25 January
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer sets the details 'start=2027-01-25'
      Then the calendar shall date week 1 from "2027-01-25" and week 2 from "2027-02-01"
      And the details shall say the course starts on "2027-01-25"

    Scenario: Not a date
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer sets the details 'start=2027-02-30'
      Then the command shall print '"2027-02-30" is not a date. Give the day teaching starts, such as 2027-01-25.'

  @stu-0106 @ears-event
  Rule: When a lecturer chooses a picture for a card, the Studio shall show a plan that copies it into the item's folder, moves any earlier picture to the bin, and takes out an icon that would show instead.

    Scenario: A picture for week 1
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer chooses "My Diagram.PNG" as the picture for "topic-01"
      Then the course shall have "topic-01/my-diagram.png"
      And the bin shall hold "topic.png"
      And "topic-01/topic.md" shall read "# Week 1\n\nThe web.\n"

    Scenario: A picture for the course
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer chooses "logo.svg" as the picture for the course
      Then the course shall have "logo.svg"
      And "properties.yaml" shall read "credits: Leigh\n"

  @stu-0107 @ears-unwanted
  Rule: If a lecturer chooses a file that is not a picture for a card, then the Studio shall change nothing and name the kinds of file a card can show.

    Scenario: A PDF chosen as a picture
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer chooses "slides.pdf" as the picture for "topic-01"
      Then the command shall print '"slides.pdf" is not a picture a card can show. Choose a PNG, JPG, JPEG, GIF or SVG file.'
      And the course shall be as it was

  @stu-0492 @ears-ubiquitous
  Rule: The Studio shall draw each card in the course with the picture, icon or usual icon Tutors shows on it, on its list and beside the picture's file name.

    Scenario: What each card shows
      Given a two-week course called "Web Development" by "Leigh"
      Then the card for "topic-01" shall draw the picture "topic.png"
      And the card for "topic-02" shall show the icon "fluent-color:book-24"
      And the card for "topic-02/talk-01-css" shall show the usual icon
      And the list in "topic-02" shall show the usual icon for "topic-02/talk-01-css"

  @stu-0493 @ears-event
  Rule: When a lecturer chooses an icon for a card, the Studio shall show a plan that writes the icon's Iconify name into the card's settings and moves any picture in its folder to the bin.

    Scenario: An icon for week 1, which had a picture
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer chooses the icon "fluent-color:code-24" for "topic-01"
      Then the command shall print 'Done: Show an icon on the card for "Week 1".'
      And "topic-01/topic.md" shall begin with the icon "fluent-color:code-24"
      And the course shall have ".tutors-bin/topic.png"

    Scenario: An icon for the course
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer chooses the icon "fluent-color:trophy-24" for the course
      Then "properties.yaml" shall begin with the icon "fluent-color:trophy-24"

  @stu-0523 @ears-event
  Rule: When a lecturer adds a video to a lecture's, lab's or topic's card, the Studio shall show a plan that writes the video's id into the folder's videoid file, where Tutors gives the card a video button.

    Scenario: A YouTube video on a lecture
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer adds the video "https://www.youtube.com/watch?v=1MMnr8gRIkQ" to "topic-02/talk-01-css"
      Then the command shall print 'Done: Play the video 1MMnr8gRIkQ on the card for "CSS".'
      And "topic-02/talk-01-css/videoid" shall read "1MMnr8gRIkQ\n"
      And the card for "topic-02/talk-01-css" shall play "1MMnr8gRIkQ"

    Scenario: A HEAnet video on a topic
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer adds the video "heanet=abc123" to "topic-01"
      Then "topic-01/videoid" shall read "heanet=abc123\n"

  @stu-0524 @ears-event
  Rule: When a lecturer gives a card's video a start or stop time, the Studio shall write the part to play after the video's id, as Tutors reads it.

    Scenario: Part of a video, as tutors-starter plays it
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer adds the video "https://youtu.be/1MMnr8gRIkQ" from "6:52" to "19:33" to "topic-02/talk-01-css"
      Then the command shall print 'Done: Play the video 1MMnr8gRIkQ, from 6:52 to 19:33 on the card for "CSS".'
      And "topic-02/talk-01-css/videoid" shall read "1MMnr8gRIkQ?start=412&1173\n"

  @stu-0525 @ears-event
  Rule: When a lecturer takes a card's video off, the Studio shall show a plan that moves its videoid file to the bin.

    Scenario: Taking a lecture's video off
      Given a two-week course called "Web Development" by "Leigh"
      And the lecturer has added the video "https://youtu.be/1MMnr8gRIkQ" to "topic-02/talk-01-css"
      When the lecturer takes the video off "topic-02/talk-01-css"
      Then the command shall print 'Done: Take the video off the card for "CSS".'
      And the course shall have ".tutors-bin/videoid"
      And the card for "topic-02/talk-01-css" shall play no video

  @stu-0526 @ears-unwanted
  Rule: If a lecturer gives a video an address Studio can't read, a time that isn't a time, or a stop before its start, then the Studio shall say what to give instead and change nothing.

    Scenario: Not a video's address
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer adds the video "http://example.com/my lecture" to "topic-02/talk-01-css"
      Then the command shall print "Paste the video's address, like https://www.youtube.com/watch?v=… or https://youtu.be/…."
      And the course shall be as it was

    Scenario: A stop before the start
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer adds the video "https://youtu.be/1MMnr8gRIkQ" from "10:00" to "2:00" to "topic-02/talk-01-css"
      Then the command shall print "The video stops before it starts. Make the stop time later than the start."
      And the course shall be as it was

    Scenario: Not a time
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer adds the video "https://youtu.be/1MMnr8gRIkQ" from "soon" to "" to "topic-02/talk-01-css"
      Then the command shall say "soon" is not a time for the start
      And the course shall be as it was

  @stu-0531 @ears-event
  Rule: When a lecturer types an icon's Iconify name for a card, the Studio shall show a plan that writes that name into the card's settings, as for an icon chosen from the picker.

    Scenario: A beehive from Material Design Icons on week 2
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer types the icon "mdi:beehive-outline" for "topic-02"
      Then "topic-02/topic.md" shall begin with the icon "mdi:beehive-outline" and no colour
      And the card for "topic-02" shall show the icon "mdi:beehive-outline"

  @stu-0532 @ears-event
  Rule: When a lecturer gives a card's icon a colour, the Studio shall show a plan that writes the colour beside the icon's name in the card's settings, as a # hex colour or a colour's name, and show the icon's name and colour on the card's picture setting.

    Scenario: A teal book on week 2, as tutors-starter's units have
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer gives "topic-02" the icon "heroicons-outline:book-open" in "00979B"
      Then the command shall print 'Done: Show an icon in #00979b on the card for "Week 2".'
      And "topic-02/topic.md" shall begin with the icon "heroicons-outline:book-open" in "#00979b"
      And the card for "topic-02" shall show the icon "heroicons-outline:book-open" in "#00979b"

    Scenario: A colour Studio reads as tutors-starter writes it
      Given a course whose week 1 has the icon "uil:flask" in the bare colour 398126
      Then the card for "topic-01" shall show the icon "uil:flask" in "#398126"

    Scenario: The picture setting offers a typed name and a colour
      Given how the card's picture setting is drawn
      Then it shall offer an Iconify name to type, and a colour beside the icon grid
      And it shall name the icon and its colour

  @stu-0533 @ears-unwanted
  Rule: If a typed icon name isn't an Iconify name or a colour isn't one Tutors can draw, then the Studio shall say how to write it and propose no plan.

    Scenario: A name without its set, and a colour that isn't one
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer types the icon "beehive" for "topic-02"
      Then the command shall print the words for "beehive" not being an Iconify name
      When the lecturer gives "topic-02" the icon "mdi:beehive-outline" in "#12345"
      Then the command shall print the words for "#12345" not being a colour
      And nothing in the course shall have changed

  @stu-0534 @ears-ubiquitous
  Rule: The Studio shall write a colour with the course's own icon, currentColor when the lecturer chose none, since Tutors shows a course's icon only when it has a colour.

    Scenario: The course's icon, with and without a colour
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer types the icon "fluent-color:trophy-24" for the course
      Then "properties.yaml" shall begin with the icon "fluent-color:trophy-24" in "currentColor"
      And the card for the course shall show the icon "fluent-color:trophy-24" with no colour
      When the lecturer gives the course the icon "mdi:school" in "teal"
      Then "properties.yaml" shall begin with the icon "mdi:school" in "teal" at last

  @stu-0535 @ears-event
  Rule: When a lecturer gives the course a Moodle page, Slack channel, Teams or Zoom meeting, YouTube channel, podcast or source on GitHub, the Studio shall show a plan that writes each address as its own line in properties.yaml and keeps every other line as it was.

    Scenario: Moodle, Slack and the source, as tutors-starter has them
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer saves the settings "moodle=https://moodle.wit.ie|slack=https://slack.com|github=https://github.com/tutors-sdk/tutors-starter/blob/master"
      Then the command shall print "Done: Change the course's links and settings: link the Moodle page, link the Slack channel, link the course's source on GitHub."
      And "properties.yaml" shall read "icon:\n  type: fluent-color:book-open-lightbulb-24\ncredits: Leigh\nmoodle: https://moodle.wit.ie\nslack: https://slack.com\ngithub: https://github.com/tutors-sdk/tutors-starter/blob/master\n"

    Scenario: A Teams meeting's long address is kept whole
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer saves the settings "teams=https://teams.microsoft.com/l/meetup-join/19:abc@thread.tacv2/1642?context=%7B%22Tid%22%7D"
      Then the course's Teams meeting shall read "https://teams.microsoft.com/l/meetup-join/19:abc@thread.tacv2/1642?context=%7B%22Tid%22%7D"

    Scenario: The settings form on the course home
      Given how the course home is drawn
      Then the course home shall offer the course's links and settings, each saved through a plan

  @stu-0536 @ears-event
  Rule: When a lecturer clears one of the course's links, the Studio shall show a plan that takes only that link's line out of properties.yaml.

    Scenario: Slack taken off
      Given a two-week course with Moodle and Slack links
      When the lecturer saves the settings "slack="
      Then the command shall print "Done: Change the course's links and settings: take off the Slack channel."
      And "properties.yaml" shall read "credits: Leigh\nmoodle: https://moodle.wit.ie\n"

  @stu-0537 @ears-event
  Rule: When a lecturer changes whether slides open over the page, whether the course is published as text for AI tools, or the course it belongs to, the Studio shall show a plan that writes lightboxpdf, llm or parent in properties.yaml as Tutors reads them.

    Scenario: The starter's switches
      Given a two-week course with Moodle and Slack links
      When the lecturer saves the settings "lightboxpdf=on|llm=on|parent=https://tutors.dev/course/tutors-reference-manual"
      Then "properties.yaml" shall read "credits: Leigh\nmoodle: https://moodle.wit.ie\nslack: https://slack.com\nlightboxpdf: true\nllm: 2\nparent: course/tutors-reference-manual\n"
      When the lecturer then saves the settings "lightboxpdf=off|llm=off|parent="
      Then "properties.yaml" shall read at last "credits: Leigh\nmoodle: https://moodle.wit.ie\nslack: https://slack.com\n"

  @stu-0548 @ears-event
  Rule: When a lecturer turns on publishing the course as text for AI tools, the Studio shall write llm 2 in properties.yaml, so Tutors shows students the link, and keep an llm the course already has.

    Scenario: Ticked on a course without it
      Given a two-week course with Moodle and Slack links
      When the lecturer saves the settings "llm=on"
      Then "properties.yaml" shall read "credits: Leigh\nmoodle: https://moodle.wit.ie\nslack: https://slack.com\nllm: 2\n"

  @stu-0538 @ears-unwanted
  Rule: If one of the course's links isn't a full https address, or the course it belongs to isn't a Tutors course, then the Studio shall say what to give and propose no plan.

    Scenario: Addresses Studio can't use
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer saves the settings "zoom=zoom.us/j/123"
      Then the command shall print "The Zoom meeting needs its full web address, starting with https://."
      When the lecturer then saves the settings "parent=my course"
      Then the command shall print the words for "my course" not being a Tutors course
      And nothing in the course shall be different

  @stu-0540 @ears-optional
  Rule: Where Advanced mode is on, the Studio shall show on the course home who can see the course: whether students sign in with GitHub, whether it is kept out of the Tutors catalogue, and the educators and students its enrollment.yaml lets in.

    Scenario: The starter's list of students
      Given a course whose students sign in, with the starter's enrollment.yaml
      When the lecturer asks who can see the course
      Then the command shall print "Students sign in with GitHub: yes"
      And the command shall also print "Students: edeleastar, Eamonn de Leasytar; edel020, Student McStudious"

  @stu-0541 @ears-event
  Rule: When a lecturer asks students to sign in with GitHub or keeps the course out of the Tutors catalogue, the Studio shall show a plan that writes auth or private in properties.yaml as Tutors reads them, and takes the line out when they turn it off.

    Scenario: Sign in, then open again
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer saves who can see it "signin=on|private=on"
      Then the command shall print "Done: Change who can see the course: ask students to sign in with GitHub, keep it out of the Tutors catalogue."
      And the properties shall read "icon:\n  type: fluent-color:book-open-lightbulb-24\ncredits: Leigh\nauth: 1\nprivate: 1\n"
      When the lecturer then saves who can see it "signin=off|private=off"
      Then the course shall be as it was

  @stu-0542 @ears-event
  Rule: When a lecturer lists the educators and students who may see the course, the Studio shall show a plan that writes enrollment.yaml with educators, a whitelist and named students as Tutors reads them, and moves the file to the bin once nobody is listed.

    Scenario: An educator and two students, then nobody
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer saves who can see it "signin=on|educators=lgriffin|students=edeleastar, Eamonn de Leastar;edel020"
      Then the command shall print "Done: Change who can see the course: ask students to sign in with GitHub, let in 1 educator, let in only 2 listed students."
      And "enrollment.yaml" shall read "educators:\n  - lgriffin\nwhitelist:\n  - edeleastar\n  - edel020\nstudents:\n  - name: Eamonn de Leastar\n    id: edeleastar\n"
      When the lecturer then saves who can see it "educators=|students="
      Then the course shall have ".tutors-bin/enrollment.yaml"
      And the course shall have no "enrollment.yaml"

  @stu-0543 @ears-unwanted
  Rule: If a lecturer lists a name that isn't a GitHub username, or lists people while students don't sign in, then the Studio shall say what to change and propose no plan.

    Scenario: Names Studio can't let in
      Given a two-week course called "Web Development" by "Leigh"
      When the lecturer saves who can see it "signin=on|students=Mona Lisa"
      Then the command shall print the words for "Mona Lisa" not being a GitHub username
      When the lecturer then saves who can see it "students=octocat"
      Then the command shall print the words for listing people without sign-in
      And nothing in the course shall be different

  @stu-0547 @ears-event
  Rule: When a lecturer chooses an icon for a card whose page's front matter has spaces after its --- lines, the Studio shall write the icon into that front matter, never a second block before it.

    Scenario: A tutors-starter lab page
      Given a two-week course called "Web Development" by "Leigh"
      And a lab in week 2 whose first page's front matter ends "---   ", as tutors-starter's do
      When the lecturer chooses the icon "uil:flask" in "#398126" for the lab
      Then the lab's first page shall have one front matter, with the icon "uil:flask" in "#398126"
