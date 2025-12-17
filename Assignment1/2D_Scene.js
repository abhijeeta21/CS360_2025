////////////////////////////////////////////////////////////////////////
// A WebGL program to render an animated 2D landscape scene
// Features: animated boats, rotating windmills and twinkling stars
////////////////////////////////////////////////////////////////////////

// WebGL context and global variables
var webglContext;
var currentColor;
var transformationMatrixStack = [];

// Model matrix - transforms objects from local object space to world space
var modelMatrix = mat4.create();
var modelMatrixUniformLocation;

// Shader attribute and uniform locations
var vertexPositionAttributeLocation;
var colorUniformLocation;

// Animation frame reference for controlling animation loop
var animationFrameId;

// Animation variables for boat movement
let largeBoatTranslationX = 0.0;
let smallBoatTranslationX = 0.0;
const LARGE_BOAT_SPEED = 0.004;
const SMALL_BOAT_SPEED = 0.003;
const BOAT_MOVEMENT_RANGE = 0.7;
let largeBoatDirection = 1;
let smallBoatDirection = 1;

// Animation variables for rotating elements (windmill and sun)
let rotationAngleRadians = 0.0;
const ROTATION_SPEED = 0.03;

// Circle rendering configuration
const CIRCLE_SEGMENTS = 100;
const CIRCLE_ANGLE_INCREMENT = (Math.PI * 2) / CIRCLE_SEGMENTS;

// Star twinkling animation variables
let starTwinkleAngle = 0.0;
const STAR_TWINKLE_SPEED = 0.08;

// Rendering mode: 's' = solid, 'w' = wireframe, 'p' = points
var renderingMode = 's';

////////////////////////////////////////////////////////////////////////
// SHADER SOURCE CODE
////////////////////////////////////////////////////////////////////////

const VERTEX_SHADER_SOURCE = `#version 300 es
in vec2 aPosition;
uniform mat4 uMMatrix;

void main() {
    gl_Position = uMMatrix * vec4(aPosition, 0.0, 1.0);
    gl_PointSize = 5.0;
}`;

const FRAGMENT_SHADER_SOURCE = `#version 300 es
precision mediump float;
out vec4 fragColor;
uniform vec4 color;

void main() {
    fragColor = color;
}`;

////////////////////////////////////////////////////////////////////////
// UTILITY FUNCTIONS
////////////////////////////////////////////////////////////////////////

/**
 * Pushes a copy of the matrix onto the stack (deep copy)
 * @param {Array} matrixStack - The matrix stack
 * @param {mat4} matrix - The matrix to push
 */
function pushMatrixToStack(matrixStack, matrix) {
    var matrixCopy = mat4.create(matrix);
    matrixStack.push(matrixCopy);
}

/**
 * Pops a matrix from the stack
 * @param {Array} matrixStack - The matrix stack
 * @returns {mat4|null} The popped matrix or null if stack is empty
 */
function popMatrixFromStack(matrixStack) {
    if (matrixStack.length > 0) {
        return matrixStack.pop();
    } else {
        console.log("Matrix stack is empty - cannot pop!");
        return null;
    }
}

/**
 * Converts degrees to radians
 * @param {number} degrees - Angle in degrees
 * @returns {number} Angle in radians
 */
function degreesToRadians(degrees) {
    return (degrees * Math.PI) / 180;
}

////////////////////////////////////////////////////////////////////////
// SHADER SETUP FUNCTIONS
////////////////////////////////////////////////////////////////////////

/**
 * Creates and compiles a vertex shader
 * @param {string} vertexShaderSource - The vertex shader source code
 * @returns {WebGLShader|null} The compiled shader or null on error
 */
function createVertexShader(vertexShaderSource) {
    const shader = webglContext.createShader(webglContext.VERTEX_SHADER);
    webglContext.shaderSource(shader, vertexShaderSource);
    webglContext.compileShader(shader);
    
    // Check compilation status
    if (!webglContext.getShaderParameter(shader, webglContext.COMPILE_STATUS)) {
        alert("Vertex shader compilation error: " + webglContext.getShaderInfoLog(shader));
        return null;
    }
    return shader;
}

/**
 * Creates and compiles a fragment shader
 * @param {string} fragmentShaderSource - The fragment shader source code
 * @returns {WebGLShader|null} The compiled shader or null on error
 */
function createFragmentShader(fragmentShaderSource) {
    const shader = webglContext.createShader(webglContext.FRAGMENT_SHADER);
    webglContext.shaderSource(shader, fragmentShaderSource);
    webglContext.compileShader(shader);
    
    // Check compilation status
    if (!webglContext.getShaderParameter(shader, webglContext.COMPILE_STATUS)) {
        alert("Fragment shader compilation error: " + webglContext.getShaderInfoLog(shader));
        return null;
    }
    return shader;
}

/**
 * Initializes the shader program
 * @returns {WebGLProgram} The linked shader program
 */
function initializeShaderProgram() {
    const shaderProgram = webglContext.createProgram();
    const vertexShader = createVertexShader(VERTEX_SHADER_SOURCE);
    const fragmentShader = createFragmentShader(FRAGMENT_SHADER_SOURCE);

    // Attach shaders to program
    webglContext.attachShader(shaderProgram, vertexShader);
    webglContext.attachShader(shaderProgram, fragmentShader);
    
    // Link the program
    webglContext.linkProgram(shaderProgram);

    // Check linking status
    if (!webglContext.getProgramParameter(shaderProgram, webglContext.LINK_STATUS)) {
        console.log("Vertex shader log:", webglContext.getShaderInfoLog(vertexShader));
        console.log("Fragment shader log:", webglContext.getShaderInfoLog(fragmentShader));
    }

    // Use the program
    webglContext.useProgram(shaderProgram);
    return shaderProgram;
}

/**
 * Initializes the WebGL context
 * @param {HTMLCanvasElement} canvas - The canvas element
 */
function initializeWebGLContext(canvas) {
    try {
        webglContext = canvas.getContext("webgl2");
        webglContext.viewportWidth = canvas.width;
        webglContext.viewportHeight = canvas.height;
    } catch (error) {
        console.error("WebGL context creation failed:", error);
    }
    
    if (!webglContext) {
        alert("WebGL initialization failed - your browser may not support WebGL2");
    }
}

////////////////////////////////////////////////////////////////////////
// GEOMETRY BUFFER CREATION FUNCTIONS
////////////////////////////////////////////////////////////////////////

// Global buffer variables for different shapes
var squareVertexBuffer, squareIndexBuffer;
var triangleVertexBuffer, triangleIndexBuffer;
var circleVertexBuffer, circleIndexBuffer;
var sunRayVertexBuffer, sunRayIndexBuffer;
var windmillBladeVertexBuffer, windmillBladeIndexBuffer;

/**
 * Creates vertex and index buffers for a square
 */
function createSquareBuffers() {
    // Square vertices (unit square centered at origin)
    const squareVertices = new Float32Array([
        0.5, 0.5,   // Top right
        -0.5, 0.5,  // Top left
        -0.5, -0.5, // Bottom left
        0.5, -0.5   // Bottom right
    ]);
    
    // Create and populate vertex buffer
    squareVertexBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, squareVertexBuffer);
    webglContext.bufferData(webglContext.ARRAY_BUFFER, squareVertices, webglContext.STATIC_DRAW);
    squareVertexBuffer.itemSize = 2;
    squareVertexBuffer.numItems = 4;

    // Square indices for triangulation
    const squareIndices = new Uint16Array([0, 1, 2, 0, 2, 3]);
    
    // Create and populate index buffer
    squareIndexBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ELEMENT_ARRAY_BUFFER, squareIndexBuffer);
    webglContext.bufferData(webglContext.ELEMENT_ARRAY_BUFFER, squareIndices, webglContext.STATIC_DRAW);
    squareIndexBuffer.itemsize = 1;
    squareIndexBuffer.numItems = 6;
}

/**
 * Renders a square with the given color and transformation matrix
 * @param {Array} color - RGBA color array
 * @param {mat4} transformMatrix - Transformation matrix
 */
function renderSquare(color, transformMatrix) {
    // Set transformation matrix
    webglContext.uniformMatrix4fv(modelMatrixUniformLocation, false, transformMatrix);

    // Bind vertex buffer and set attribute pointer
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, squareVertexBuffer);
    webglContext.vertexAttribPointer(vertexPositionAttributeLocation, squareVertexBuffer.itemSize, webglContext.FLOAT, false, 0, 0);

    // Bind index buffer and set color
    webglContext.bindBuffer(webglContext.ELEMENT_ARRAY_BUFFER, squareIndexBuffer);
    webglContext.uniform4fv(colorUniformLocation, color);

    // Render based on current mode
    if (renderingMode === 's') {
        webglContext.drawElements(webglContext.TRIANGLES, squareIndexBuffer.numItems, webglContext.UNSIGNED_SHORT, 0);
    } else if (renderingMode === 'w') {
        webglContext.drawElements(webglContext.LINE_LOOP, squareIndexBuffer.numItems, webglContext.UNSIGNED_SHORT, 0);
    } else if (renderingMode === 'p') {
        webglContext.drawElements(webglContext.POINTS, squareIndexBuffer.numItems, webglContext.UNSIGNED_SHORT, 0);
    }
}

/**
 * Creates vertex and index buffers for a triangle
 */
function createTriangleBuffers() {
    // Triangle vertices (equilateral triangle)
    const triangleVertices = new Float32Array([
        0.0, 0.5,   // Top vertex
        -0.5, -0.5, // Bottom left
        0.5, -0.5   // Bottom right
    ]);
    
    // Create and populate vertex buffer
    triangleVertexBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, triangleVertexBuffer);
    webglContext.bufferData(webglContext.ARRAY_BUFFER, triangleVertices, webglContext.STATIC_DRAW);
    triangleVertexBuffer.itemSize = 2;
    triangleVertexBuffer.numItems = 3;

    // Triangle indices
    const triangleIndices = new Uint16Array([0, 1, 2]);
    
    // Create and populate index buffer
    triangleIndexBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ELEMENT_ARRAY_BUFFER, triangleIndexBuffer);
    webglContext.bufferData(webglContext.ELEMENT_ARRAY_BUFFER, triangleIndices, webglContext.STATIC_DRAW);
    triangleIndexBuffer.itemsize = 1;
    triangleIndexBuffer.numItems = 3;
}

/**
 * Renders a triangle with the given color and transformation matrix
 * @param {Array} color - RGBA color array
 * @param {mat4} transformMatrix - Transformation matrix
 */
function renderTriangle(color, transformMatrix) {
    // Set transformation matrix
    webglContext.uniformMatrix4fv(modelMatrixUniformLocation, false, transformMatrix);

    // Bind vertex buffer and set attribute pointer
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, triangleVertexBuffer);
    webglContext.vertexAttribPointer(vertexPositionAttributeLocation, triangleVertexBuffer.itemSize, webglContext.FLOAT, false, 0, 0);

    // Bind index buffer and set color
    webglContext.bindBuffer(webglContext.ELEMENT_ARRAY_BUFFER, triangleIndexBuffer);
    webglContext.uniform4fv(colorUniformLocation, color);

    // Render based on current mode
    if (renderingMode === 's') {
        webglContext.drawElements(webglContext.TRIANGLES, triangleIndexBuffer.numItems, webglContext.UNSIGNED_SHORT, 0);
    } else if (renderingMode === 'w') {
        webglContext.drawElements(webglContext.LINE_LOOP, triangleIndexBuffer.numItems, webglContext.UNSIGNED_SHORT, 0);
    } else if (renderingMode === 'p') {
        webglContext.drawElements(webglContext.POINTS, triangleIndexBuffer.numItems, webglContext.UNSIGNED_SHORT, 0);
    }
}

/**
 * Creates vertex and index buffers for a circle
 */
function createCircleBuffers() {
    // Start with center point
    const circleVertices = [0, 0];
    
    // Generate vertices around the circle
    for (let i = 0; i < CIRCLE_SEGMENTS; i++) {
        const angle = CIRCLE_ANGLE_INCREMENT * i;
        const x = Math.cos(angle);
        const y = Math.sin(angle);
        circleVertices.push(x, y);
    }

    // Create and populate vertex buffer
    const vertexArray = new Float32Array(circleVertices);
    circleVertexBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, circleVertexBuffer);
    webglContext.bufferData(webglContext.ARRAY_BUFFER, vertexArray, webglContext.STATIC_DRAW);
    circleVertexBuffer.itemSize = 2;
    circleVertexBuffer.numItems = CIRCLE_SEGMENTS + 1;

    // Generate indices for triangle fan
    const circleIndices = [0, 1, CIRCLE_SEGMENTS];
    for (let i = 0; i < CIRCLE_SEGMENTS; i++) {
        circleIndices.push(0, i, i + 1);
    }

    // Create and populate index buffer
    const indexArray = new Uint16Array(circleIndices);
    circleIndexBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ELEMENT_ARRAY_BUFFER, circleIndexBuffer);
    webglContext.bufferData(webglContext.ELEMENT_ARRAY_BUFFER, indexArray, webglContext.STATIC_DRAW);
    circleIndexBuffer.itemsize = 1;
    circleIndexBuffer.numItems = circleIndices.length;
}

/**
 * Renders a circle with the given color and transformation matrix
 * @param {Array} color - RGBA color array
 * @param {mat4} transformMatrix - Transformation matrix
 */
function renderCircle(color, transformMatrix) {
    // Set transformation matrix
    webglContext.uniformMatrix4fv(modelMatrixUniformLocation, false, transformMatrix);

    // Bind vertex buffer and set attribute pointer
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, circleVertexBuffer);
    webglContext.vertexAttribPointer(vertexPositionAttributeLocation, circleVertexBuffer.itemSize, webglContext.FLOAT, false, 0, 0);

    // Bind index buffer and set color
    webglContext.bindBuffer(webglContext.ELEMENT_ARRAY_BUFFER, circleIndexBuffer);
    webglContext.uniform4fv(colorUniformLocation, color);

    // Render based on current mode
    if (renderingMode === 's') {
        webglContext.drawElements(webglContext.TRIANGLES, circleIndexBuffer.numItems, webglContext.UNSIGNED_SHORT, 0);
    } else if (renderingMode === 'w') {
        webglContext.drawElements(webglContext.LINE_LOOP, circleIndexBuffer.numItems, webglContext.UNSIGNED_SHORT, 0);
    } else if (renderingMode === 'p') {
        webglContext.drawElements(webglContext.POINTS, circleIndexBuffer.numItems, webglContext.UNSIGNED_SHORT, 0);
    }
}

/**
 * Creates vertex and index buffers for sun rays (8 radiating lines)
 */
function createSunRayBuffers() {
    // Start with center point
    const rayVertices = [0, 0];
    
    // Create 8 ray endpoints
    for (let i = 0; i < 8; i++) {
        const angle = (Math.PI * 2) * i / 8;
        const x = Math.cos(angle);
        const y = Math.sin(angle);
        rayVertices.push(x, y);
    }
    
    // Create and populate vertex buffer
    const vertexArray = new Float32Array(rayVertices);
    sunRayVertexBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, sunRayVertexBuffer);
    webglContext.bufferData(webglContext.ARRAY_BUFFER, vertexArray, webglContext.STATIC_DRAW);
    sunRayVertexBuffer.itemSize = 2;
    sunRayVertexBuffer.numItems = 9;

    // Create indices for lines from center to each ray endpoint
    const rayIndices = [];
    for (let i = 0; i < 8; i++) {
        rayIndices.push(0, i + 1);
    }

    // Create and populate index buffer
    const indexArray = new Uint16Array(rayIndices);
    sunRayIndexBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ELEMENT_ARRAY_BUFFER, sunRayIndexBuffer);
    webglContext.bufferData(webglContext.ELEMENT_ARRAY_BUFFER, indexArray, webglContext.STATIC_DRAW);
    sunRayIndexBuffer.itemsize = 1;
    sunRayIndexBuffer.numItems = rayIndices.length;
}

/**
 * Renders sun rays with the given color and transformation matrix
 * @param {Array} color - RGBA color array
 * @param {mat4} transformMatrix - Transformation matrix
 */
function renderSunRays(color, transformMatrix) {
    // Set transformation matrix
    webglContext.uniformMatrix4fv(modelMatrixUniformLocation, false, transformMatrix);

    // Bind vertex buffer and set attribute pointer
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, sunRayVertexBuffer);
    webglContext.vertexAttribPointer(vertexPositionAttributeLocation, sunRayVertexBuffer.itemSize, webglContext.FLOAT, false, 0, 0);

    // Bind index buffer and set color
    webglContext.bindBuffer(webglContext.ELEMENT_ARRAY_BUFFER, sunRayIndexBuffer);
    webglContext.uniform4fv(colorUniformLocation, color);

    // Render as lines (even in solid mode for rays)
    if (renderingMode === 'p') {
        webglContext.drawElements(webglContext.POINTS, sunRayIndexBuffer.numItems, webglContext.UNSIGNED_SHORT, 0);
    } else {
        webglContext.drawElements(webglContext.LINE_STRIP, sunRayIndexBuffer.numItems, webglContext.UNSIGNED_SHORT, 0);
    }
}

/**
 * Creates vertex and index buffers for windmill blades (4 triangular blades)
 */
function createWindmillBladeBuffers() {
    // Start with center point
    const bladeVertices = [0, 0];
    
    // Create 16 points around circle for blade positioning
    for (let i = 0; i < 16; i++) {
        const angle = (Math.PI * 2) * i / 16;
        const x = Math.cos(angle);
        const y = Math.sin(angle);
        bladeVertices.push(x, y);
    }
    
    // Create and populate vertex buffer
    const vertexArray = new Float32Array(bladeVertices);
    windmillBladeVertexBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, windmillBladeVertexBuffer);
    webglContext.bufferData(webglContext.ARRAY_BUFFER, vertexArray, webglContext.STATIC_DRAW);
    windmillBladeVertexBuffer.itemSize = 2;
    windmillBladeVertexBuffer.numItems = 17; // 16 perimeter points + 1 center = 17

    // Create indices for 4 blades (every 4th point creates a blade)
    const bladeIndices = [];
    for (let i = 1; i < 16; i = i + 4) {
        bladeIndices.push(0, i, i + 1);
    }

    // Create and populate index buffer - FIX: Use ELEMENT_ARRAY_BUFFER
    const indexArray = new Uint16Array(bladeIndices);
    windmillBladeIndexBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ELEMENT_ARRAY_BUFFER, windmillBladeIndexBuffer);
    webglContext.bufferData(webglContext.ELEMENT_ARRAY_BUFFER, indexArray, webglContext.STATIC_DRAW);
    windmillBladeIndexBuffer.itemsize = 1;
    windmillBladeIndexBuffer.numItems = bladeIndices.length;
}

/**
 * Renders windmill blades with the given color and transformation matrix
 * @param {Array} color - RGBA color array
 * @param {mat4} transformMatrix - Transformation matrix
 */
function renderWindmillBlades(color, transformMatrix) {
    // Set transformation matrix
    webglContext.uniformMatrix4fv(modelMatrixUniformLocation, false, transformMatrix);

    // Bind vertex buffer and set attribute pointer
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, windmillBladeVertexBuffer);
    webglContext.vertexAttribPointer(vertexPositionAttributeLocation, windmillBladeVertexBuffer.itemSize, webglContext.FLOAT, false, 0, 0);

    // Bind index buffer and set color
    webglContext.bindBuffer(webglContext.ELEMENT_ARRAY_BUFFER, windmillBladeIndexBuffer);
    webglContext.uniform4fv(colorUniformLocation, color);

    // Render based on current mode
    if (renderingMode === 's') {
        // FIX: Use TRIANGLES instead of TRIANGLE_FAN
        webglContext.drawElements(webglContext.TRIANGLES, windmillBladeIndexBuffer.numItems, webglContext.UNSIGNED_SHORT, 0);
    } else if (renderingMode === 'w') {
        webglContext.drawElements(webglContext.LINE_LOOP, windmillBladeIndexBuffer.numItems, webglContext.UNSIGNED_SHORT, 0);
    } else if (renderingMode === 'p') {
        webglContext.drawElements(webglContext.POINTS, windmillBladeIndexBuffer.numItems, webglContext.UNSIGNED_SHORT, 0);
    }
}

////////////////////////////////////////////////////////////////////////
// SCENE OBJECT RENDERING FUNCTIONS
////////////////////////////////////////////////////////////////////////

/**
 * Renders the sky (black background for night scene)
 */
function renderSky() {
    mat4.identity(modelMatrix);
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    
    // Black sky color for night scene
    currentColor = [0, 0, 0, 1];
    
    // Position and scale the sky
    modelMatrix = mat4.translate(modelMatrix, [0.0, 0.6, 0]);
    modelMatrix = mat4.scale(modelMatrix, [3.0, 1.2, 1.0]);
    
    renderSquare(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);
}

/**
 * Renders an animated sun with rotating rays
 * @param {number} currentRotationAngle - Current rotation angle for animation
 */
function renderAnimatedSun(currentRotationAngle) {
    // Render sun body
    mat4.identity(modelMatrix);
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    
    // White sun color
    currentColor = [1.0, 1.0, 1.0, 1];
    
    // Position and scale the sun
    modelMatrix = mat4.translate(modelMatrix, [-0.7, 0.84, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.1, 0.1, 1.0]);
    
    renderCircle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render rotating sun rays
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    
    // Position, scale, and rotate the rays
    modelMatrix = mat4.translate(modelMatrix, [-0.7, 0.84, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.15, 0.15, 1.0]);
    modelMatrix = mat4.rotate(modelMatrix, currentRotationAngle, [0, 0, 1]);
    
    renderSunRays(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);
}

/**
 * Renders cloud formations in the sky
 */
function renderClouds() {
    mat4.identity(modelMatrix);
    
    // Cloud colors (white and light gray)
    const whiteCloudColor = [1.0, 1.0, 1.0, 1.0];
    const grayCloudColor = [0.7, 0.7, 0.7, 1.0];

    // Main cloud body (gray)
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = grayCloudColor;
    modelMatrix = mat4.translate(modelMatrix, [-0.8, 0.55, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.25, 0.13, 1.0]);
    renderCircle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Cloud highlight (white)
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = whiteCloudColor;
    modelMatrix = mat4.translate(modelMatrix, [-0.55, 0.52, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.2, 0.09, 1.0]);
    renderCircle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Small cloud wisp (gray)
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = grayCloudColor;
    modelMatrix = mat4.translate(modelMatrix, [-0.3, 0.52, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.1, 0.05, 1.0]);
    renderCircle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);
}

/**
 * Renders mountain formations with multiple triangular peaks
 * @param {number} primaryPeakX - X position of main peak
 * @param {number} primaryPeakY - Y position of main peak
 * @param {number} mountainScaleX - X scale factor
 * @param {number} mountainScaleY - Y scale factor
 * @param {number} secondaryPeakX - X position of secondary peak (optional)
 * @param {number} secondaryPeakY - Y position of secondary peak (optional)
 * @param {boolean} isSinglePeak - Whether mountain has only one peak
 */
function renderMountain(primaryPeakX, primaryPeakY, mountainScaleX, mountainScaleY, 
                       secondaryPeakX = 0, secondaryPeakY = 0, isSinglePeak = false) {
    // Mountain colors
    const darkMountainColor = [0.41, 0.31, 0.22, 1.0];
    const lightMountainColor = [0.57, 0.45, 0.31, 1.0];

    // Render main peak
    mat4.identity(modelMatrix);
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    
    // Use light color for single peaks, dark for multi-peak mountains
    currentColor = isSinglePeak ? lightMountainColor : darkMountainColor;
    
    modelMatrix = mat4.translate(modelMatrix, [primaryPeakX, primaryPeakY, 0]);
    modelMatrix = mat4.scale(modelMatrix, [mountainScaleX, mountainScaleY, 1.0]);
    
    renderTriangle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render secondary peak if not a single peak mountain
    if (!isSinglePeak) {
        pushMatrixToStack(transformationMatrixStack, modelMatrix);
        currentColor = lightMountainColor;
        
        modelMatrix = mat4.translate(modelMatrix, [secondaryPeakX, secondaryPeakY, 0]);
        modelMatrix = mat4.rotate(modelMatrix, 6.5, [0, 0, 1]);
        modelMatrix = mat4.scale(modelMatrix, [mountainScaleX, mountainScaleY, 1.0]);
        
        renderTriangle(currentColor, modelMatrix);
        modelMatrix = popMatrixFromStack(transformationMatrixStack);
    }
}

/**
 * Renders the ground plane
 */
function renderGround() {
    mat4.identity(modelMatrix);
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    
    // Green ground color
    currentColor = [0.0, 0.90, 0.50, 1.0];
    
    // Position and scale the ground
    modelMatrix = mat4.translate(modelMatrix, [0.0, -0.6, 0]);
    modelMatrix = mat4.scale(modelMatrix, [3.0, 1.2, 1.0]);
    
    renderSquare(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);
}

/**
 * Renders decorative lines on the river surface
 * @param {boolean} applyTranslation - Whether to apply additional translation
 * @param {number} translateX - X translation offset
 * @param {number} translateY - Y translation offset
 */
function renderRiverLines(applyTranslation = false, translateX = 0, translateY = 0) {
    mat4.identity(modelMatrix);
    
    // Apply global translation if specified
    if (applyTranslation) {
        modelMatrix = mat4.translate(modelMatrix, [translateX, translateY, 0]);
    }
    
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    
    // Light gray/white lines
    currentColor = [0.9, 0.9, 0.9, 0.8];
    
    // Position, rotate, and scale the line
    modelMatrix = mat4.translate(modelMatrix, [-0.7, -0.19, 0]);
    modelMatrix = mat4.rotate(modelMatrix, 4.71, [0, 0, 1]);
    modelMatrix = mat4.scale(modelMatrix, [0.003, 0.4, 1.0]);
    
    renderSquare(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);
}

/**
 * Renders the river with surface lines
 */
function renderRiver() {
    // Render main river body
    mat4.identity(modelMatrix);
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    
    // Blue water color with transparency
    currentColor = [0, 0, 0.8, 0.8];
    
    // Position and scale the river
    modelMatrix = mat4.translate(modelMatrix, [0.0, -0.17, 0]);
    modelMatrix = mat4.scale(modelMatrix, [3.0, 0.25, 1.0]);
    
    renderSquare(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render decorative lines on river surface
    renderRiverLines();
    renderRiverLines(true, 0.85, 0.1);
    renderRiverLines(true, 1.5, -0.06);
}

/**
 * Renders a road using a triangular shape
 */
function renderRoad() {
    mat4.identity(modelMatrix);
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    
    // Olive green road color
    currentColor = [0.39, 0.69, 0.20, 1.0];
    
    // Position, rotate, and scale the road
    modelMatrix = mat4.translate(modelMatrix, [0.6, -0.8, 0]);
    modelMatrix = mat4.rotate(modelMatrix, 7.2, [0, 0, 1]);
    modelMatrix = mat4.scale(modelMatrix, [1.6, 2, 1.0]);
    
    renderTriangle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);
}

/**
 * Renders a tree with layered triangular foliage and trunk
 * @param {boolean} applyTransformation - Whether to apply global transformation
 * @param {number} globalTranslateX - Global X translation
 * @param {number} globalTranslateY - Global Y translation
 * @param {number} globalScaleX - Global X scale
 * @param {number} globalScaleY - Global Y scale
 */
function renderTree(applyTransformation = false, globalTranslateX = 0, globalTranslateY = 0, 
                   globalScaleX = 0, globalScaleY = 0) {
    mat4.identity(modelMatrix);
    
    // Apply global transformation if specified
    if (applyTransformation) {
        modelMatrix = mat4.translate(modelMatrix, [globalTranslateX, globalTranslateY, 0]);
        modelMatrix = mat4.scale(modelMatrix, [globalScaleX, globalScaleY, 0]);
    }

    // Render bottom foliage layer
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = [0.30, 0.59, 0.21, 1.0];
    
    modelMatrix = mat4.translate(modelMatrix, [0.55, 0.45, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.35, 0.3, 1.0]);
    
    renderTriangle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render middle foliage layer
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = [0.30, 0.70, 0.30, 1.0];
    
    modelMatrix = mat4.translate(modelMatrix, [0.55, 0.5, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.375, 0.3, 1.0]);
    
    renderTriangle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render top foliage layer
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = [0.38, 0.78, 0.16, 1.0];
    
    modelMatrix = mat4.translate(modelMatrix, [0.55, 0.55, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.4, 0.3, 1.0]);
    
    renderTriangle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render tree trunk
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = [0.57, 0.36, 0.15, 1.0];
    
    modelMatrix = mat4.translate(modelMatrix, [0.55, 0.14, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.04, 0.33, 1.0]);
    
    renderSquare(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);
}

/**
 * Renders an animated boat with optional size variation
 * @param {number} currentTranslationX - Current X position for animation
 * @param {boolean} isSmallBoat - Whether to render a smaller boat
 */
function renderAnimatedBoat(currentTranslationX, isSmallBoat = false) {
    mat4.identity(modelMatrix);

    // Apply global translation for boat movement
    if (isSmallBoat) {
        modelMatrix = mat4.translate(modelMatrix, [currentTranslationX, 0.09, 0]);
    } else {
        modelMatrix = mat4.translate(modelMatrix, [currentTranslationX, 0.0, 0]);
    }

    // Light gray boat color
    const boatColor = [0.83, 0.83, 0.83, 1];
    const blackColor = [0, 0, 0, 1.0];

    // Render boat hull
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = boatColor;
    
    modelMatrix = mat4.translate(modelMatrix, [0, -0.15, 0]);
    if (isSmallBoat) {
        modelMatrix = mat4.scale(modelMatrix, [0.12, 0.03, 1.0]);
    } else {
        modelMatrix = mat4.scale(modelMatrix, [0.18, 0.06, 1.0]);
    }
    
    renderSquare(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render left hull end
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    if (isSmallBoat) {
        modelMatrix = mat4.translate(modelMatrix, [-0.058, -0.15, 0]);
    } else {
        modelMatrix = mat4.translate(modelMatrix, [-0.09, -0.15, 0]);
    }
    
    modelMatrix = mat4.rotate(modelMatrix, -3.15, [0, 0, 1]);
    if (isSmallBoat) {
        modelMatrix = mat4.scale(modelMatrix, [0.05, 0.03, 1.0]);
    } else {
        modelMatrix = mat4.scale(modelMatrix, [0.1, 0.06, 1.0]);
    }
    
    renderTriangle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render right hull end
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    if (isSmallBoat) {
        modelMatrix = mat4.translate(modelMatrix, [0.058, -0.15, 0]);
    } else {
        modelMatrix = mat4.translate(modelMatrix, [0.09, -0.15, 0]);
    }
    
    modelMatrix = mat4.rotate(modelMatrix, -3.15, [0, 0, 1]);
    if (isSmallBoat) {
        modelMatrix = mat4.scale(modelMatrix, [0.05, 0.03, 1.0]);
    } else {
        modelMatrix = mat4.scale(modelMatrix, [0.1, 0.06, 1.0]);
    }
    
    renderTriangle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render main mast
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = blackColor;
    
    if (isSmallBoat) {
        modelMatrix = mat4.translate(modelMatrix, [0.005, -0.072, 0]);
        modelMatrix = mat4.scale(modelMatrix, [0.005, 0.125, 1.0]);
    } else {
        modelMatrix = mat4.translate(modelMatrix, [0.01, 0.006, 0]);
        modelMatrix = mat4.scale(modelMatrix, [0.01, 0.25, 1.0]);
    }
    
    renderSquare(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render angled support mast
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = blackColor;
    
    if (isSmallBoat) {
        modelMatrix = mat4.translate(modelMatrix, [-0.019, -0.08, 0]);
    } else {
        modelMatrix = mat4.translate(modelMatrix, [-0.03, -0.01, 0]);
    }
    
    modelMatrix = mat4.rotate(modelMatrix, 5.9, [0, 0, 1]);
    if (isSmallBoat) {
        modelMatrix = mat4.scale(modelMatrix, [0.0025, 0.115, 1.0]);
    } else {
        modelMatrix = mat4.scale(modelMatrix, [0.005, 0.23, 1.0]);
    }
    
    renderSquare(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render sail
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    if (isSmallBoat) {
        currentColor = [0.45, 0.17, 0.65, 1.0]; // Purple sail for small boat
        modelMatrix = mat4.translate(modelMatrix, [0.05, -0.06, 0]);
    } else {
        currentColor = [1, 0, 0, 0.9]; // Red sail for large boat
        modelMatrix = mat4.translate(modelMatrix, [0.115, 0.006, 0]);
    }
    
    modelMatrix = mat4.rotate(modelMatrix, 4.72, [0, 0, 1]);
    if (isSmallBoat) {
        modelMatrix = mat4.scale(modelMatrix, [0.09, 0.09, 1.0]);
    } else {
        modelMatrix = mat4.scale(modelMatrix, [0.2, 0.2, 1.0]);
    }
    
    renderTriangle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);
}

/**
 * Renders a twinkling star at the specified position
 * @param {number} starPositionX - X position of the star
 * @param {number} starPositionY - Y position of the star
 * @param {number} baseScale - Base scale factor for the star
 */
function renderTwinklingStar(starPositionX, starPositionY, baseScale) {
    mat4.identity(modelMatrix);
    
    // Calculate twinkling effect (scale oscillation)
    const twinkleScale = 0.7 + 0.3 * Math.sin(starTwinkleAngle);
    const finalScale = baseScale * twinkleScale;
    
    // White star color
    const starColor = [1.0, 1.0, 1.0, 1.0];

    // Render 4 triangular points to form a 4-pointed star
    for (let pointIndex = 0; pointIndex < 4; pointIndex++) {
        pushMatrixToStack(transformationMatrixStack, modelMatrix);
        currentColor = starColor;
        
        // Calculate rotation angle for each point (90 degrees apart)
        const pointAngle = (pointIndex * 90 * Math.PI) / 180;
        
        modelMatrix = mat4.translate(modelMatrix, [starPositionX, starPositionY, 0]);
        modelMatrix = mat4.rotate(modelMatrix, pointAngle, [0, 0, 1]);
        modelMatrix = mat4.translate(modelMatrix, [0, 0.025 * finalScale, 0]);
        modelMatrix = mat4.scale(modelMatrix, [0.025 * finalScale, 0.08 * finalScale, 1.0]);
        
        renderTriangle(currentColor, modelMatrix);
        modelMatrix = popMatrixFromStack(transformationMatrixStack);
    }
    
    // Render center circle to connect all star points
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = starColor;
    
    modelMatrix = mat4.translate(modelMatrix, [starPositionX, starPositionY, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.012 * finalScale, 0.012 * finalScale, 1.0]);
    
    renderCircle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);
}

/**
 * Renders an animated windmill with rotating blades
 * @param {number} currentRotationAngle - Current rotation angle for blade animation
 * @param {boolean} applyTransformation - Whether to apply global transformation
 * @param {number} globalTranslateX - Global X translation
 * @param {number} globalTranslateY - Global Y translation
 */
function renderAnimatedWindmill(currentRotationAngle, applyTransformation = false, 
                               globalTranslateX = 0, globalTranslateY = 0) {
    mat4.identity(modelMatrix);
    
    // Apply global transformation if specified
    if (applyTransformation) {
        modelMatrix = mat4.translate(modelMatrix, [globalTranslateX, globalTranslateY, 0]);
    }

    // Black windmill structure color
    const windmillStructureColor = [0, 0, 0, 1.0];
    // Yellow blade color
    const bladeColor = [0.8, 0.75, 0, 1];

    // Render windmill tower
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = windmillStructureColor;
    
    modelMatrix = mat4.translate(modelMatrix, [0.7, -0.25, 0]);
    if (applyTransformation) {
        modelMatrix = mat4.scale(modelMatrix, [0.02, 0.35, 1.0]);
    } else {
        modelMatrix = mat4.scale(modelMatrix, [0.03, 0.55, 1.0]);
    }
    
    renderSquare(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render rotating blades
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = bladeColor;
    
    if (applyTransformation) {
        modelMatrix = mat4.translate(modelMatrix, [0.7, -0.04, 0]);
        modelMatrix = mat4.scale(modelMatrix, [0.15, 0.15, 1.0]);
    } else {
        modelMatrix = mat4.translate(modelMatrix, [0.7, 0.06, 0]);
        modelMatrix = mat4.scale(modelMatrix, [0.2, 0.2, 1.0]);
    }
    
    // Apply rotation for animation
    modelMatrix = mat4.rotate(modelMatrix, currentRotationAngle, [0, 0, 1]);
    
    renderWindmillBlades(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render center hub
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = windmillStructureColor;
    
    if (applyTransformation) {
        modelMatrix = mat4.translate(modelMatrix, [0.7, -0.055, 0]);
        modelMatrix = mat4.scale(modelMatrix, [0.02, 0.02, 1.0]);
    } else {
        modelMatrix = mat4.translate(modelMatrix, [0.7, 0.053, 0]);
        modelMatrix = mat4.scale(modelMatrix, [0.03, 0.03, 1.0]);
    }
    
    renderCircle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);
}

/**
 * Renders decorative bushes with multiple circular components
 * @param {boolean} applyTransformation - Whether to apply global transformation
 * @param {number} globalTranslateX - Global X translation
 * @param {number} globalTranslateY - Global Y translation
 * @param {number} globalScale - Global scale factor
 */
function renderBush(applyTransformation = false, globalTranslateX = 0, globalTranslateY = 0, globalScale = 0) {
    mat4.identity(modelMatrix);
    
    // Apply global transformation if specified
    if (applyTransformation) {
        modelMatrix = mat4.translate(modelMatrix, [globalTranslateX, globalTranslateY, 0]);
        modelMatrix = mat4.scale(modelMatrix, [globalScale, globalScale, 0]);
    }

    // Bush component colors (different shades of green)
    const lightGreenColor = [0, 0.7, 0, 0.9];
    const darkGreenColor = [0, 0.4, 0, 0.9];
    const mediumGreenColor = [0, 0.51, 0, 0.9];

    // Render main bush body
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = lightGreenColor;
    
    modelMatrix = mat4.translate(modelMatrix, [-1, -0.55, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.075, 0.055, 1.0]);
    
    renderCircle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render secondary bush component
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = darkGreenColor;
    
    modelMatrix = mat4.translate(modelMatrix, [-0.72, -0.55, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.07, 0.05, 1.0]);
    
    renderCircle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render connecting bush component
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = mediumGreenColor;
    
    modelMatrix = mat4.translate(modelMatrix, [-0.86, -0.53, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.13, 0.09, 1.0]);
    
    renderCircle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);
}

/**
 * Renders a house with roof, walls, windows, and door
 */
function renderHouse() {
    mat4.identity(modelMatrix);

    // House color scheme
    const roofColor = [0.99, 0.30, 0.00, 1.0]; // Orange roof
    const wallColor = [0.83, 0.83, 0.83, 1];   // Gray walls
    const windowDoorColor = [0.85, 0.7, 0, 0.9]; // Yellow windows/door

    // Render main roof section
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = roofColor;
    
    modelMatrix = mat4.translate(modelMatrix, [-0.55, -0.3, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.4, 0.2, 1.0]);
    
    renderSquare(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render left roof triangle
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [-0.75, -0.3, 0]);
    modelMatrix = mat4.rotate(modelMatrix, 6.285, [0, 0, 1]);
    modelMatrix = mat4.scale(modelMatrix, [0.25, 0.2, 1.0]);
    
    renderTriangle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render right roof triangle
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [-0.35, -0.3, 0]);
    modelMatrix = mat4.rotate(modelMatrix, 6.285, [0, 0, 1]);
    modelMatrix = mat4.scale(modelMatrix, [0.25, 0.2, 1.0]);
    
    renderTriangle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render house walls
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = wallColor;
    
    modelMatrix = mat4.translate(modelMatrix, [-0.55, -0.525, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.5, 0.25, 1.0]);
    
    renderSquare(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render left window
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = windowDoorColor;
    
    modelMatrix = mat4.translate(modelMatrix, [-0.7, -0.47, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.08, 0.08, 1.0]);
    
    renderSquare(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render right window
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [-0.4, -0.47, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.08, 0.08, 1.0]);
    
    renderSquare(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render front door
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [-0.55, -0.56, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.08, 0.18, 1.0]);
    
    renderSquare(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);
}

/**
 * Renders a car wheel with rim and tire
 * @param {boolean} applyTransformation - Whether to apply global transformation
 * @param {number} globalTranslateX - Global X translation for positioning second wheel
 */
function renderCarWheel(applyTransformation = false, globalTranslateX = 0) {
    mat4.identity(modelMatrix);
    
    // Apply global transformation if specified (for second wheel)
    if (applyTransformation) {
        modelMatrix = mat4.translate(modelMatrix, [globalTranslateX, 0, 0]);
    }

    // Wheel colors
    const tireColor = [0, 0, 0, 1];           // Black tire
    const rimColor = [0.51, 0.51, 0.51, 1];  // Gray rim

    // Render tire (outer circle)
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = tireColor;
    
    modelMatrix = mat4.translate(modelMatrix, [-0.63, -0.87, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.04, 0.04, 1.0]);
    
    renderCircle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render rim (inner circle)
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = rimColor;
    
    modelMatrix = mat4.translate(modelMatrix, [-0.63, -0.87, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.03, 0.03, 1.0]);
    
    renderCircle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);
}

/**
 * Renders a complete car with chassis, cabin, window, and wheels
 */
function renderCar() {
    mat4.identity(modelMatrix);

    // Car color scheme
    const cabinColor = [0, 0.4, 0.8, 1];     // Dark blue cabin
    const windowColor = [0.8, 0.8, 0.8, 1];  // Light gray window
    const chassisColor = [0, 0.5, 0.9, 0.9]; // Light blue chassis

    // Render cabin (semi-elliptical shape using circle)
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = cabinColor;
    
    modelMatrix = mat4.translate(modelMatrix, [-0.5, -0.74, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.14, 0.09, 1.0]);
    
    renderCircle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render window
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = windowColor;
    
    modelMatrix = mat4.translate(modelMatrix, [-0.5, -0.74, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.17, 0.10, 1.0]);
    
    renderSquare(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render car wheels
    renderCarWheel();
    renderCarWheel(true, 0.27);

    // Render main chassis (central part)
    mat4.identity(modelMatrix);
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    currentColor = chassisColor;
    
    modelMatrix = mat4.translate(modelMatrix, [-0.5, -0.8, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.39, 0.1, 1.0]);
    
    renderSquare(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render left chassis end
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [-0.305, -0.8, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.14, 0.1, 1.0]);
    
    renderTriangle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);

    // Render right chassis end
    pushMatrixToStack(transformationMatrixStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [-0.695, -0.8, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.14, 0.1, 1.0]);
    
    renderTriangle(currentColor, modelMatrix);
    modelMatrix = popMatrixFromStack(transformationMatrixStack);
}


function drawScene() {
    webglContext.viewport(0, 0, webglContext.viewportWidth, webglContext.viewportHeight);
    webglContext.clearColor(0.0, 0.0, 0.0, 1.0);
    webglContext.clear(webglContext.COLOR_BUFFER_BIT | webglContext.DEPTH_BUFFER_BIT);

    if (animationFrameId) {
        window.cancelAnimationFrame(animationFrameId);
    }

    function animate() {
        // Update animation variables
        rotationAngleRadians += ROTATION_SPEED;
        starTwinkleAngle += STAR_TWINKLE_SPEED;

        largeBoatTranslationX += LARGE_BOAT_SPEED * largeBoatDirection;
        if (Math.abs(largeBoatTranslationX) > BOAT_MOVEMENT_RANGE) largeBoatDirection *= -1;

        smallBoatTranslationX += SMALL_BOAT_SPEED * smallBoatDirection;
        if (Math.abs(smallBoatTranslationX) > BOAT_MOVEMENT_RANGE) smallBoatDirection *= -1;

        // Draw all scene objects (call your render* functions here)
        renderSky();
        renderAnimatedSun(rotationAngleRadians);
        renderClouds();

        // Mountains
        renderMountain(-0.6, 0.09, 1.2, 0.4, -0.555, 0.095);
        renderMountain(-0.076, 0.09, 1.8, 0.55, -0.014, 0.096);
        renderMountain(0.7, 0.12, 1.0, 0.3, -0.545, -0.005, true);

        renderGround();
        renderRoad();
        renderRiver();

        // Stars
        renderTwinklingStar(-0.1, 0.7, 0.5);
        renderTwinklingStar(0.0, 0.5, 0.4);
        renderTwinklingStar(0.05, 0.6, 0.5);
        renderTwinklingStar(0.35, 0.75, 0.8);
        renderTwinklingStar(0.6, 0.9, 0.4);

        // Trees
        renderTree(true, 0.35, 0, 0.85, 0.85);
        renderTree();
        renderTree(true, -0.2, 0, 0.8, 0.8);

        // Boats
        renderAnimatedBoat(largeBoatTranslationX);
        renderAnimatedBoat(smallBoatTranslationX, true);

        // Windmills
        renderAnimatedWindmill(rotationAngleRadians);
        renderAnimatedWindmill(rotationAngleRadians, true, -0.2, 0.1);

        // Bushes
        renderBush();
        renderBush(true, 0.8, 0, 1.02);
        renderBush(true, 1.48, -0.13, 1.6);
        renderBush(true, 2.15, 0.25, 1.3);

        renderHouse();
        renderCar();

        // Next frame
        animationFrameId = window.requestAnimationFrame(animate);
    }
    animate();
}


function webGLStart() {
    var canvas = document.getElementById("scenery");
    initializeWebGLContext(canvas);
    const shaderProgram = initializeShaderProgram();

    // Get attribute/uniform locations
    vertexPositionAttributeLocation = webglContext.getAttribLocation(shaderProgram, "aPosition");
    modelMatrixUniformLocation = webglContext.getUniformLocation(shaderProgram, "uMMatrix");
    colorUniformLocation = webglContext.getUniformLocation(shaderProgram, "color");

    // Enable vertex attribute array
    webglContext.enableVertexAttribArray(vertexPositionAttributeLocation);

    // Initialize geometry buffers
    createSquareBuffers();
    createTriangleBuffers();
    createCircleBuffers();
    createSunRayBuffers();
    createWindmillBladeBuffers();

    // Start drawing the scene
    drawScene();
}

function changeView(mode) {
    renderingMode = mode;
    drawScene();
}
