# The AI tutor

Tutors is getting an AI tutor for students. It answers only from your course and says no when it can't. You decide how much it may say, and a course where you decide nothing has no tutor.

Tutors doesn't offer students a tutor yet. What you set here is kept in your course for when it does.

## Turning it on

On the course home, find **The AI tutor**.

1. Choose who the course is for. The choice sets the most the tutor may give away.
2. Choose what happens to an answer: **You approve each answer first**, **Students see answers at once**, or **No AI answers**.
3. Press **Save what the tutor may do**, then **Make this change**.

To take the tutor off the course, choose **No AI tutor in this course** and save.

## Allowing less in one place

Open a topic, a lecture or a lab. **The AI tutor** says what applies there, and lets you allow less: no answers in an exam topic, or only a pointer to the right page in an assessed lab. Studio never offers more than the place above allows. Change that first if you want more.

In a lab, tick the **Steps that hold a solution**. The tutor never reads those out or gives them away.

A limit stays with what you set it on. Move, rename or reorder a topic and its limit goes along.

## Trying it

With an assistant chosen in Settings, **Try the tutor** is under the limits on the course home and on each topic, lecture and lab. Type what a student might ask and press **Ask the tutor**. In a lab, choose the step the student is on.

Studio shows the answer and where in the course it came from, or why there is none. The tutor stops an answer that gives away more than you allow, that points at nothing in the course, or that repeats a solution. Under it are the limit that applied and the model that spoke.

- Save your limits first: the tutor answers under what is saved.
- The first question after a change takes longer, because Tutors builds the course again.
- With a model on this computer, nothing leaves it. Claude reads the course only once you allow it on **Check and publish**.
- Students may get a different model, so the wording can differ. The limits are the same.

Nothing you ask here is kept unless you say so.

## Saying what is right

Under an answer, press **This is right**, **This goes too far** or **It should have refused**, then **Make this change**. Studio keeps the question, where it was asked and what you said.

The course home lists the **Questions you have judged**. After you change the limits or the model, press **Ask them all again**. Studio says which ones the tutor now gets wrong, how, and which are new since the last time.

A right answer doesn't have to be word for word the same. It has to give away no more than it did, and rely on the same pages.

## The files

Studio keeps the limits in `ai.yaml` and the questions you judged in `ai-golden.yaml`, both in the course folder. Students never see the second. You can write either by hand; comments of your own go when Studio next saves it.
