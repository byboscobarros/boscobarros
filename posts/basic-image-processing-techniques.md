---
title: Image Processing - The Begin
date: 2026-12-11
summary: A review of the foundational techniques of image processing and the math behind them.
cover: /assets/mirror-world-cover.jpg
coverAlt: A dark, reflective surface splitting the frame, with a distorted mirror image rippling below it
coverCaption: Everything we see is reflected light.
---

## Prelude

I just started a postgraduate course in AI. It is a new phase for me, and I am treating it as a fresh start.

Part of this journey is a challenge I set for myself: to review the basic and advanced math I will need, and to pick up the IT concepts I only partly understood before. I do not want to skip over the foundations this time.

That is what this series is for. I will work through concepts one at a time and write down what I learn. I am starting with the basic techniques of image processing, because it is concrete and visual, and the math shows up directly in the result.

If you are doing something similar, I hope these notes help. First of all, they are my way of making sure I understand what I am reading.

## The mirror world

The human eye is a light sensor. Light travels from a source, like the sun or a light bulb, to the surface of objects. Each object absorbs part of the light spectrum and reflects the rest. The reflected light enters our eyes and is projected onto the retina, which sits at the back of the eye.

Here we have a mind-blowing fact: we live in a mirror world. Everything we see is reflected light from objects. Nothing has a color of its own; the color we perceive depends on which part of the light spectrum the object absorbs and which part it reflects.

Once the image is projected onto the retina, the retina converts it into nerve impulses and sends them to the brain, where the brain processes and recognizes the image.


A camera sensor works the same way. Light reflected from objects passes through the lens and is projected onto the sensor. The sensor converts the light intensity into an electrical charge, which is then digitized.

The sensor is divided into a grid of many small light-sensing units, and each unit records the brightness at a single point in the image. And this single point is what we call a pixel.

## The image as a matrix

Put those pixels in the rows and columns where they sit on the sensor, and you have what the computer actually works with: an image is a matrix of pixels.

Each pixel holds a value. In grayscale, that value is a single number from 0 to 255, where 0 is black and 255 is white. Everything in between is a shade of gray.

In color, each pixel holds an array of three numbers, also from 0 to 255, one for each channel: red, green, and blue (RGB). The value in each channel says how much of that color is present, and the three together define the pixel's color.


A grayscale image with $m$ rows and $n$ columns is a matrix $I$, where each entry $I(x, y)$ is the intensity of the pixel at column $x$, row $y$, a value in the interval $[0, 255]$:

$$
I =
\begin{bmatrix}
I(1,1) & I(2,1) & \cdots & I(n,1) \\
I(1,2) & I(2,2) & \cdots & I(n,2) \\
\vdots & \vdots & \ddots & \vdots \\
I(1,m) & I(2,m) & \cdots & I(n,m)
\end{bmatrix}
$$

Each intensity value satisfies $I(x,y) \in [0,255]$.

As a concrete example, this is a tiny $3 \times 3$ grayscale image, small enough to see by hand:

$$
I =
\begin{bmatrix}
125 & 10 & 240 \\
30 & 90 & 200 \\
255 & 60 & 0
\end{bmatrix}
$$

Each entry is one pixel. The value scales from 0 (black) to 255 (white), so the bright corner sits at position $(3,1)$ with a value of 240, while the dark corner at $(3,3)$ is 0.

![A 3 by 3 grayscale image, drawn as nine blocks from black to white](/assets/grayscale-3x3.png)

A color image in RGB is the same idea, except each pixel is a triple of three channels instead of a single number:

$$
I(x,y) =
\begin{bmatrix}
R(x,y) \\
G(x,y) \\
B(x,y)
\end{bmatrix},
\qquad R(x,y), G(x,y), B(x,y) \in [0,255]
$$

Here is the same $3 \times 3$ grid as a color image. Each block is one pixel, drawn from its three channel values:

![A 3 by 3 color image, drawn as nine blocks of red, green, and blue](/assets/rgb-3x3.png)

Writing out the whole image, each entry is the pixel's RGB triple:

$$
I =
\begin{bmatrix}
(255, 0, 0)     & (0, 255, 0)     & (0, 0, 255) \\
(255, 255, 0)   & (255, 0, 255)   & (0, 255, 255) \\
(255, 255, 255) & (128, 128, 128) & (0, 0, 0)
\end{bmatrix}
$$

## Pixel neighborhoods

A neighborhood of the pixel $I(x, y)$ is the set of pixels around it. Two kinds show up again and again, because they decide which pixels count as connected to each other.

The **4-neighborhood** holds the four pixels that share an edge with $I(x, y)$: the ones directly above, below, left, and right.

$$
N_4(x, y) = \big\{ (x{+}1, y),\, (x{-}1, y),\, (x, y{+}1),\, (x, y{-}1) \big\}
$$

The **8-neighborhood** adds the four diagonal pixels, so it holds everything that touches $I(x, y)$, including the corners:

$$
N_8(x, y) = N_4(x, y) \cup \big\{ (x{+}1, y{+}1),\, (x{+}1, y{-}1),\, (x{-}1, y{+}1),\, (x{-}1, y{-}1) \big\}
$$

The difference matters because it changes what an operation can see. A pixel at the edge or corner of the image has a smaller neighborhood, since some of those positions fall outside the image.


A neighborhood becomes useful the moment we stop treating each pixel in isolation and start combining it with the pixels around it. The simplest example is smoothing.

Say we want to soften an image by replacing each pixel with the average of its neighborhood. Over the 8-neighborhood plus the pixel itself, the new value is:

$$
I'(x, y) = \frac{1}{9} \sum_{dx=-1}^{1} \sum_{dy=-1}^{1} I(x{+}dx, y{+}dy)
$$

Read it from the inside out. The two sums run $dx$ and $dy$ over the offsets $-1$, $0$, and $1$, so they walk a $3 \times 3$ block of pixels around $I(x, y)$. The pair $(x{+}dx, y{+}dy)$ points at each of those nine positions: left, right, up, down, the four diagonals, and $I(x, y)$ itself when both offsets are zero. The expression adds those nine values together, and the fraction in front divides the total by 9: the average. The result $I'(x, y)$ is the new value that replaces the pixel at $(x, y)$.

Consider a small grayscale patch with one bright pixel in the middle and dark pixels around it:

$$
I =
\begin{bmatrix}
5 & 5 & 5 \\
5 & 50 & 5 \\
5 & 5 & 5
\end{bmatrix}
$$

Averaging the 3 by 3 block around the center gives:

$$
I'(2, 2) = \frac{5 \cdot 8 + 50 \cdot 1}{9} = \frac{90}{9} = 10
$$

The bright 50 gets pulled down to 10. That is exactly what a blur does: it spreads each pixel's value across its neighbors, so isolated bright or dark spots fade into the background. This one operation, the mean over a neighborhood, is the seed of every filter that follows.

## Pixel distance

A neighborhood is a set of pixels, but it raises a question we have not answered yet: how far apart are two pixels? Distance turns out to be another one of those ideas that changes shape depending on how you measure it.

Take two pixels, $p = (x_1, y_1)$ and $q = (x_2, y_2)$. The three distances that matter most in image processing are:

**Euclidean distance** is the straight-line distance we are used to:

$$
D_E(p, q) = \sqrt{(x_1 - x_2)^2 + (y_1 - y_2)^2}
$$

![Two points on a grid joined by a straight diagonal line](/assets/distance-euclidean.png)

**Manhattan distance**, also called city-block distance, counts only horizontal and vertical movement, the way you would walk between two street corners in a grid:

$$
D_M(p, q) = |x_1 - x_2| + |y_1 - y_2|
$$

![Two points on a grid joined by a right-angle path that moves only horizontally and vertically](/assets/distance-manhattan.png)

**Chebyshev distance**, also called chessboard distance, is the largest of the horizontal and vertical offsets. It is the number of moves a king needs to reach its target on a chessboard:

$$
D_C(p, q) = \max\big(|x_1 - x_2|,\ |y_1 - y_2|\big)
$$

![Two points on a grid joined by a path of diagonal and straight king moves](/assets/distance-chebyshev.png)

These are not three names for the same thing. They disagree about the diagonal. Consider the pixel directly above and the pixel one up and one left: between two pixels a step apart, Euclidean gives $\sqrt{2}$, Manhattan gives $2$, and Chebyshev gives $1$.

A worked example makes the disagreement concrete. Take $p = (1, 1)$ and $q = (4, 3)$, the same two points drawn in the images above. The horizontal offset is $x_1 - x_2 = 3$ and the vertical offset is $y_1 - y_2 = 2$:

- Euclidean measures the diagonal directly: $D_E = \sqrt{3^2 + 2^2} = \sqrt{13} \approx 3.61$.
- Manhattan walks right three steps and up two, no shortcuts: $D_M = 3 + 2 = 5$.
- Chebyshev takes the larger offset: $D_C = \max(3, 2) = 3$.

The three values, about $3.61$, $5$, and $3$, tell the same story as the $\sqrt{2}$, $2$, and $1$ from the single diagonal step: Euclidean sees the shortest path, Manhattan sees only right-angle moves, and Chebyshev lets the diagonal count as a single step.

That disagreement is exactly where our two neighborhoods come from. The 4-neighborhood $N_4$ is the set of pixels at Manhattan distance 1, and the 8-neighborhood $N_8$ is the set at Chebyshev distance 1. The choice of metric is a choice about whether a diagonal counts as one step or two.

Which distance to use depends on what you are doing. Euclidean fits measurements of real, continuous space, like the physical size of an object. Manhattan and Chebyshev fit the grid itself, so they show up in algorithms that walk across pixels, where only the number of steps matters.

## Where this leaves us

We started with light and ended with a matrix of numbers. In between, the image changed shape three times: from a physical scene, to signals on a sensor, to a grid of pixels, and finally to a value at each position we can add, average, and measure.

The mean filter was the first hint of the real work. It is one weighted sum over a neighborhood, applied everywhere. Everything this article is heading toward, blurring, sharpening, edge detection, morphing, is the same idea with a different set of weights. That is the deep dive for the next article.

For now, the ground is set: a pixel is a value at a position, a neighborhood is the set of positions around it, and distance is a choice about how those positions relate. That is enough to describe most of image processing, one kernel at a time.

## Postlude

This is the first step in a longer review. I did not set out to reinvent image processing, only to rebuild the foundations I had been using without really understanding them.

What surprised me most is how far a few small ideas carry you. A pixel is just a number with a position. Add a neighborhood and you have a filter. Add a distance and you have shape. The math is simple, but each piece earns its place the moment you see what it can do.

I will keep these posts short and build the next one on this. The follow-up articles will dive into filters, convolution, and edge detection, each time starting from the ground we set here.

If something in this post is unclear, or if I got a detail wrong, tell me. The point of this whole exercise is to catch my own gaps, and that works better with a second pair of eyes.

*Written by human, helped with AI.*
