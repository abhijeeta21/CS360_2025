/**
 * 3D Rendering System with Multiple Shading Techniques
 * This program implements and demonstrates three shading models:
 * 1. Flat Shading (per-face)
 * 2. Gouraud Shading (per-vertex)
 * 3. Phong Shading (per-fragment)
 */

// Core WebGL variables

// Shader program objects
let flatShaderProgram;
let gouraudShaderProgram;
let phongShaderProgram;

// Lighting uniform locations
let uLightPositionLocation;
let uAmbientColorLocation;
let uDiffuseColorLocation;
let uSpecularColorLocation;
let renderContext;
let displayCanvas;

// Matrix management
let transformStack = [];

// Geometry buffers for objects
let boxBuffer;
let boxIndexBuffer;
let boxNormalBuffer;
let sphereBuffer;
let sphereIndexBuffer; 
let sphereNormalBuffer;

// Sphere geometry data
let sphereVertices = [];
let sphereIndices = [];
let sphereNormals = [];

// Shader attribute and uniform locations
let vertexPositionAttribute;
let vertexNormalAttribute;
let projectionMatrixUniform;
let modelMatrixUniform;
let viewMatrixUniform;
let normalMatrixUniform;

// Rotation angles for each viewport scene
let rotationX1 = 0.0;
let rotationY1 = 0.0;
let rotationX2 = 0.0;
let rotationY2 = 0.0;
let rotationX3 = 0.0;
let rotationY3 = 0.0;
let lastMouseX = 0.0;
let lastMouseY = 0.0;

// Current active scene for interaction
let activeViewport = 0;

// Initialize transformation matrices
let viewMatrix = mat4.create();    // Camera view transform
let modelMatrix = mat4.create();   // Object model transform
let projMatrix = mat4.create();    // Projection transform
let normalMatrix = mat3.create();  // Normal transformation matrix

// Lighting parameters
let lightPos = [5, 4, 4];
let ambientLightColor = [1, 1, 1];
let diffuseLightColor = [1.0, 1.0, 1.0];
let specularLightColor = [1.0, 1.0, 1.0];

// Camera configuration
let cameraPosition = [0.0, 0.0, 2.0];
let lookAtPoint = [0.0, 0.0, 0.0];
let upVector = [0.0, 1.0, 0.0];


/////////////////////////////////////
// SHADER DEFINITIONS
/////////////////////////////////////

/**
 * Flat Shading Implementation 
 * Calculates lighting per-face in the fragment shader
 */
// Vertex shader for flat shading
const flatVertexShaderSource = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
uniform mat4 uMMatrix;
uniform mat4 uPMatrix;
uniform mat4 uVMatrix;

out mat4 viewMatrix;
out vec3 vPosEyeSpace;
out vec3 vNormal;  // Declare vNormal as an output variable

void main() {
    // Calculate final position in clip space
    mat4 projViewModelMatrix;
    projViewModelMatrix = uPMatrix * uVMatrix * uMMatrix;
    gl_Position = projViewModelMatrix * vec4(aPosition, 1.0);
    
    // Pass view matrix and eye-space position to fragment shader
    viewMatrix = uVMatrix;
    vPosEyeSpace = (uVMatrix * uMMatrix * vec4(aPosition, 1.0)).xyz;
    // Use the normal attribute to prevent it from being optimized away
    vNormal = aNormal;
}`;

// Fragment shader for flat shading
const flatFragmentShaderSource = `#version 300 es
precision mediump float;
in vec3 vPosEyeSpace;
in vec3 vNormal;
uniform vec3 uLightPosition;
uniform vec3 uAmbientColor;
uniform vec3 uDiffuseColor;
uniform vec3 uSpecularColor;
in mat4 viewMatrix;

out vec4 fragColor;

void main() {
    // Calculate face normal using derivatives
    vec3 faceNormal = normalize(cross(dFdx(vPosEyeSpace), dFdy(vPosEyeSpace)));

    // Calculate light direction in eye space
    vec3 lightDirection = normalize(uLightPosition - vPosEyeSpace);

    // Calculate reflection vector for specular component
    vec3 reflectionVector = normalize(-reflect(lightDirection, faceNormal));

    // Calculate view vector (eye to fragment)
    vec3 viewDirection = normalize(-vPosEyeSpace);

    // Calculate lighting components
    float ambientFactor = 0.15;
    float diffuseFactor = max(dot(lightDirection, faceNormal), 0.0);
    float specularFactor = pow(max(dot(reflectionVector, viewDirection), 0.0), 32.0);

    // Combine lighting components
    vec3 finalColor = uAmbientColor * ambientFactor + 
                     uDiffuseColor * diffuseFactor + 
                     uSpecularColor * specularFactor;

    fragColor = vec4(finalColor, 1.0);
}`;


/**
 * Gouraud Shading Implementation
 * Calculates lighting per-vertex and interpolates in fragment shader
 */
// Vertex shader for Gouraud (per-vertex) shading
const gouraudVertexShaderSource = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
uniform mat4 uMMatrix;
uniform mat4 uPMatrix;
uniform mat4 uVMatrix;

out vec3 fColor;

uniform vec3 uLightPosition;
uniform vec3 uAmbientColor;
uniform vec3 uDiffuseColor;
uniform vec3 uSpecularColor;

void main() {
    // Transform vertex position to eye space
    vec3 vertexEyeSpace = (uVMatrix * uMMatrix * vec4(aPosition, 1.0)).xyz;

    // Transform and normalize vertex normal
    vec3 transformedNormal = normalize((transpose(inverse(mat3(uVMatrix * uMMatrix)))) * aNormal);

    // Calculate light direction and view direction
    vec3 lightDirection = normalize(uLightPosition - vertexEyeSpace);
    vec3 viewDirection = normalize(-vertexEyeSpace);

    // Calculate Phong lighting components
    float diffuseFactor = max(dot(transformedNormal, lightDirection), 0.0);
    float specularFactor = pow(max(dot(-reflect(lightDirection, transformedNormal), viewDirection), 0.0), 32.0);
    float ambientFactor = 0.15;
    
    // Combine lighting components for final vertex color
    fColor = uAmbientColor * ambientFactor + 
             uDiffuseColor * diffuseFactor + 
             uSpecularColor * specularFactor;

    // Calculate final vertex position
    gl_Position = uPMatrix * uVMatrix * uMMatrix * vec4(aPosition, 1.0);
}`;

// Fragment shader for Gouraud (per-vertex) shading
const gouraudFragmentShaderSource = `#version 300 es
precision mediump float;
in vec3 fColor;
out vec4 fragColor;

void main() {
    // Simply use the interpolated color from vertices
    fragColor = vec4(fColor, 1.0);
}`;


/**
 * Phong Shading Implementation
 * Interpolates normals and calculates lighting per-fragment
 */
// Vertex shader for Phong (per-fragment) shading
const phongVertexShaderSource = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
uniform mat4 uMMatrix;
uniform mat4 uPMatrix;
uniform mat4 uVMatrix;

out vec3 vPosEyeSpace;
out vec3 normalEyeSpace;

out vec3 L;
out vec3 V;

uniform vec3 uLightPosition;

void main() {
    // Transform vertex position to eye space
    vPosEyeSpace = (uVMatrix * uMMatrix * vec4(aPosition, 1.0)).xyz;

    // Transform normal to eye space (will be interpolated)
    normalEyeSpace = normalize(mat3(uVMatrix * uMMatrix) * aNormal);

    // Precalculate light and view directions (will be interpolated)
    L = normalize(uLightPosition - vPosEyeSpace);
    V = normalize(-vPosEyeSpace);

    // Calculate final vertex position
    gl_Position = uPMatrix * uVMatrix * uMMatrix * vec4(aPosition, 1.0);
}`;

// Fragment shader for Phong (per-fragment) shading
const phongFragmentShaderSource = `#version 300 es
precision mediump float;
out vec4 fragColor;

in vec3 normalEyeSpace;
in vec3 L;
in vec3 V;
in vec3 vPosEyeSpace;

uniform vec3 uAmbientColor;
uniform vec3 uDiffuseColor;
uniform vec3 uSpecularColor;

void main() {
    // Renormalize interpolated vectors
    vec3 normal = normalize(normalEyeSpace);
    vec3 lightDirection = normalize(L);
    vec3 viewDirection = normalize(V);

    // Calculate reflection vector for specular lighting
    vec3 reflectionVector = normalize(-reflect(lightDirection, normal));

    // Calculate lighting components
    float diffuseFactor = max(dot(normal, lightDirection), 0.0);
    float specularFactor = pow(max(dot(reflectionVector, viewDirection), 0.0), 32.0);
    float ambientFactor = 0.15;
    
    // Combine lighting components for final fragment color
    vec3 finalColor = uAmbientColor * ambientFactor + 
                     uDiffuseColor * diffuseFactor + 
                     uSpecularColor * specularFactor;
                     
    fragColor = vec4(finalColor, 1.0);
}`;


/**
 * Get and validate attribute and uniform locations for a shader program
 * @param {WebGLProgram} program - The shader program to validate
 * @returns {boolean} - Whether all required attributes and uniforms were found
 */
function validateAttributeLocations(program) {
    if (!program) {
        console.error("Cannot validate null shader program");
        return false;
    }

    // Disable any previously enabled vertex attributes
    if (vertexPositionAttribute !== undefined && vertexPositionAttribute !== -1) {
        renderContext.disableVertexAttribArray(vertexPositionAttribute);
    }
    if (vertexNormalAttribute !== undefined && vertexNormalAttribute !== -1) {
        renderContext.disableVertexAttribArray(vertexNormalAttribute);
    }
    
    // Get attribute locations
    vertexPositionAttribute = renderContext.getAttribLocation(program, "aPosition");
    vertexNormalAttribute = renderContext.getAttribLocation(program, "aNormal");
    
    // Check for invalid locations
    if (vertexPositionAttribute === -1) {
        console.error("Could not find aPosition attribute in shader");
    }
    if (vertexNormalAttribute === -1) {
        console.error("Could not find aNormal attribute in shader");
    }
    
    // Only enable valid attributes
    if (vertexPositionAttribute !== -1) {
        renderContext.enableVertexAttribArray(vertexPositionAttribute);
    }
    if (vertexNormalAttribute !== -1) {
        renderContext.enableVertexAttribArray(vertexNormalAttribute);
    }
    
    // Get uniform locations
    modelMatrixUniform = renderContext.getUniformLocation(program, "uMMatrix");
    viewMatrixUniform = renderContext.getUniformLocation(program, "uVMatrix");
    projectionMatrixUniform = renderContext.getUniformLocation(program, "uPMatrix");
    uLightPositionLocation = renderContext.getUniformLocation(program, 'uLightPosition');
    uAmbientColorLocation = renderContext.getUniformLocation(program, 'uAmbientColor');
    uDiffuseColorLocation = renderContext.getUniformLocation(program, 'uDiffuseColor');
    uSpecularColorLocation = renderContext.getUniformLocation(program, 'uSpecularColor');
    
    // Return true if all required attributes were found
    return vertexPositionAttribute !== -1 && vertexNormalAttribute !== -1;
}
/**
 * Compiles a vertex shader from source code
 * @param {string} shaderSource - Source code for the shader
 * @returns {WebGLShader} - Compiled shader or null if compilation failed
 */
function compileVertexShader(shaderSource) {
    const shader = renderContext.createShader(renderContext.VERTEX_SHADER);
    renderContext.shaderSource(shader, shaderSource);
    renderContext.compileShader(shader);
    
    // Validate compilation status
    if (!renderContext.getShaderParameter(shader, renderContext.COMPILE_STATUS)) {
        console.error("Vertex shader compilation error:", renderContext.getShaderInfoLog(shader));
        return null;
    }
    return shader;
}

/**
 * Compiles a fragment shader from source code
 * @param {string} shaderSource - Source code for the shader
 * @returns {WebGLShader} - Compiled shader or null if compilation failed
 */
function compileFragmentShader(shaderSource) {
    const shader = renderContext.createShader(renderContext.FRAGMENT_SHADER);
    renderContext.shaderSource(shader, shaderSource);
    renderContext.compileShader(shader);
    
    // Validate compilation status
    if (!renderContext.getShaderParameter(shader, renderContext.COMPILE_STATUS)) {
        console.error("Fragment shader compilation error:", renderContext.getShaderInfoLog(shader));
        return null;
    }
    return shader;
}

/**
 * Creates and links a shader program from vertex and fragment shaders
 * @param {string} vertexShaderSource - Vertex shader source code
 * @param {string} fragmentShaderSource - Fragment shader source code
 * @returns {WebGLProgram} - Linked shader program or null if creation failed
 */
function createShaderProgram(vertexShaderSource, fragmentShaderSource) {
    // Create program and attach shaders
    const program = renderContext.createProgram();
    const vertShader = compileVertexShader(vertexShaderSource);
    const fragShader = compileFragmentShader(fragmentShaderSource);

    if (!vertShader || !fragShader) {
        console.error("Failed to compile shaders");
        return null;
    }

    renderContext.attachShader(program, vertShader);
    renderContext.attachShader(program, fragShader);
    renderContext.linkProgram(program);

    // Validate program linking
    if (!renderContext.getProgramParameter(program, renderContext.LINK_STATUS)) {
        console.error("Shader program linking error:", renderContext.getProgramInfoLog(program));
        return null;
    }

    // Validate program
    renderContext.validateProgram(program);
    if (!renderContext.getProgramParameter(program, renderContext.VALIDATE_STATUS)) {
        console.error("Error validating program:", renderContext.getProgramInfoLog(program));
        return null;
    }

    return program;
}

/**
 * Initialize WebGL context and configuration
 * @param {HTMLCanvasElement} canvas - The canvas element to render to
 */
function setupWebGL(canvas) {
    try {
        renderContext = canvas.getContext("webgl2");
        renderContext.viewportWidth = canvas.width;
        renderContext.viewportHeight = canvas.height;
    } catch (e) {
        console.error("WebGL context creation error:", e);
    }
    
    if (!renderContext) {
        alert("WebGL initialization failed. Your browser may not support WebGL2.");
    }
}

/**
 * Convert degrees to radians
 * @param {number} degrees - Angle in degrees
 * @returns {number} - Angle in radians
 */
function convertToRadians(degrees) {
    return (degrees * Math.PI) / 180;
}

/**
 * Push a copy of a matrix onto a stack
 * @param {Array} stack - The matrix stack
 * @param {mat4} matrix - The matrix to push
 */
function pushMatrixToStack(stack, matrix) {
    // Create a deep copy of the matrix
    const matrixCopy = mat4.create(matrix);
    stack.push(matrixCopy);
}

/**
 * Pop a matrix from a stack
 * @param {Array} stack - The matrix stack
 * @returns {mat4} - The popped matrix
 */
function popMatrixFromStack(stack) {
    if (stack.length > 0) {
        return stack.pop();
    } else {
        console.warn("Matrix stack underflow - attempting to pop from empty stack");
        return mat4.create(); // Return identity matrix as fallback
    }
}

/**
 * Generate sphere geometry with normals
 * @param {number} slices - Number of slices around the sphere
 * @param {number} stacks - Number of stacks from pole to pole
 * @param {number} radius - Radius of the sphere
 */
function generateSphereGeometry(slices, stacks, radius) {
    // Clear existing geometry data
    sphereVertices = [];
    sphereIndices = [];
    sphereNormals = [];
  
    // Generate the bottom pole vertices
    for (let i = 0; i < slices; i++) {
        // South pole vertex
        sphereVertices.push(0);
        sphereVertices.push(-radius);
        sphereVertices.push(0);
    
        // South pole normal
        sphereNormals.push(0);
        sphereNormals.push(-1.0);
        sphereNormals.push(0);
    }
  
    // Generate vertices for each stack except poles
    for (let stack = 1; stack < stacks - 1; stack++) {
        // Calculate the angle for this stack (phi)
        const phi = (stack * 2 * Math.PI) / slices - Math.PI / 2;
        
        // Generate vertices around this stack
        for (let slice = 0; slice < slices; slice++) {
            // Calculate the angle for this slice (theta)
            const theta = (slice * 2 * Math.PI) / slices;
            
            // Calculate vertex position using spherical coordinates
            const x = radius * Math.cos(phi) * Math.cos(theta);
            const y = radius * Math.sin(phi);
            const z = radius * Math.cos(phi) * Math.sin(theta);
            
            // Add vertex position
            sphereVertices.push(x);
            sphereVertices.push(y);
            sphereVertices.push(z);
    
            // Add vertex normal (normalized position vector)
            sphereNormals.push(Math.cos(phi) * Math.cos(theta));
            sphereNormals.push(Math.sin(phi));
            sphereNormals.push(Math.cos(phi) * Math.sin(theta));
        }
    }
  
    // Generate the top pole vertices
    for (let i = 0; i < slices; i++) {
        // North pole vertex
        sphereVertices.push(0);
        sphereVertices.push(radius);
        sphereVertices.push(0);
    
        // North pole normal
        sphereNormals.push(0);
        sphereNormals.push(1.0);
        sphereNormals.push(0);
    }
  
    // Generate triangle indices
    for (let stack = 0; stack < stacks - 1; stack++) {
        for (let slice = 0; slice <= slices; slice++) {
            // Calculate vertex indices
            const currentSlice = slice % slices;
            const nextSlice = (slice + 1) % slices;
            
            const lowerIndex = (stack + 1) * slices + currentSlice;
            const lowerIndexPrev = stack * slices + currentSlice;
            const lowerIndexNext = stack * slices + nextSlice;
            
            const upperIndex = (stack + 1) * slices + currentSlice;
            const upperIndexPrev = stack * slices + nextSlice;
            const upperIndexNext = (stack + 1) * slices + nextSlice;
    
            // Add triangles for this quad face
            sphereIndices.push(lowerIndex);
            sphereIndices.push(lowerIndexPrev);
            sphereIndices.push(lowerIndexNext);
            
            sphereIndices.push(upperIndex);
            sphereIndices.push(upperIndexPrev);
            sphereIndices.push(upperIndexNext);
        }
    }
}
  
/**
 * Create WebGL buffers for sphere geometry
 */
function createSphereBuffers() {
    // Generate sphere geometry
    const slices = 30; // Must be even for proper pole connections
    const stacks = slices / 2 + 1;
    const radius = 0.5;
    
    generateSphereGeometry(slices, stacks, radius);
  
    // Create and populate vertex buffer
    sphereBuffer = renderContext.createBuffer();
    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, sphereBuffer);
    renderContext.bufferData(renderContext.ARRAY_BUFFER, new Float32Array(sphereVertices), renderContext.STATIC_DRAW);
    sphereBuffer.itemSize = 3;
    sphereBuffer.numItems = slices * stacks;
  
    // Create and populate normal buffer
    sphereNormalBuffer = renderContext.createBuffer();
    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, sphereNormalBuffer);
    renderContext.bufferData(renderContext.ARRAY_BUFFER, new Float32Array(sphereNormals), renderContext.STATIC_DRAW);
    sphereNormalBuffer.itemSize = 3;
    sphereNormalBuffer.numItems = slices * stacks;
  
    // Create and populate index buffer
    sphereIndexBuffer = renderContext.createBuffer();
    renderContext.bindBuffer(renderContext.ELEMENT_ARRAY_BUFFER, sphereIndexBuffer);
    renderContext.bufferData(
      renderContext.ELEMENT_ARRAY_BUFFER,
      new Uint32Array(sphereIndices),
      renderContext.STATIC_DRAW
    );
    sphereIndexBuffer.itemSize = 1;
    sphereIndexBuffer.numItems = (stacks - 1) * 6 * (slices + 1);
}
/**
 * Render a sphere with current transformation and lighting
 */
function renderSphere() {
    // Skip rendering if attributes are invalid
    if (vertexPositionAttribute === -1 || vertexNormalAttribute === -1) {
        console.error("Cannot render sphere: invalid attribute locations");
        return;
    }

    // Bind and enable vertex position buffer
    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, sphereBuffer);
    renderContext.vertexAttribPointer(
        vertexPositionAttribute, 
        sphereBuffer.itemSize, 
        renderContext.FLOAT, 
        false, 0, 0
    );

    // Bind and enable normal buffer
    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, sphereNormalBuffer);
    renderContext.vertexAttribPointer(
        vertexNormalAttribute,
        sphereNormalBuffer.itemSize, 
        renderContext.FLOAT, 
        false, 0, 0
    );

    // Bind index buffer for drawing elements
    renderContext.bindBuffer(renderContext.ELEMENT_ARRAY_BUFFER, sphereIndexBuffer);

    // Set uniform values for transformation matrices
    if (modelMatrixUniform) {
        renderContext.uniformMatrix4fv(modelMatrixUniform, false, modelMatrix);
    }
    if (viewMatrixUniform) {
        renderContext.uniformMatrix4fv(viewMatrixUniform, false, viewMatrix);
    }
    if (projectionMatrixUniform) {
        renderContext.uniformMatrix4fv(projectionMatrixUniform, false, projMatrix);
    }
    
    // Set uniform values for lighting
    if (uLightPositionLocation) {
        renderContext.uniform3fv(uLightPositionLocation, lightPos);
    }
    if (uAmbientColorLocation) {
        renderContext.uniform3fv(uAmbientColorLocation, ambientLightColor);
    }
    if (uDiffuseColorLocation) {
        renderContext.uniform3fv(uDiffuseColorLocation, diffuseLightColor);
    }
    if (uSpecularColorLocation) {
        renderContext.uniform3fv(uSpecularColorLocation, specularLightColor);
    }

    // Draw the sphere using indexed triangles
    renderContext.drawElements(
        renderContext.TRIANGLES, 
        sphereIndexBuffer.numItems, 
        renderContext.UNSIGNED_INT, 
        0
    );
}
/**
 * Create WebGL buffers for cube geometry with normals
 */
function createCubeBuffers() {
    // Define cube vertex positions
    const cubeVertices = [
        // Front face
        -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5,
        // Back face
        -0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5, -0.5,
        // Top face
        -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5,
        // Bottom face
        -0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, -0.5, 0.5, -0.5, -0.5, 0.5,
        // Right face
        0.5, -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5,
        // Left face
        -0.5, -0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5,
    ];
    
    // Create and populate vertex buffer
    boxBuffer = renderContext.createBuffer();
    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, boxBuffer);
    renderContext.bufferData(renderContext.ARRAY_BUFFER, new Float32Array(cubeVertices), renderContext.STATIC_DRAW);
    boxBuffer.itemSize = 3;
    boxBuffer.numItems = cubeVertices.length / 3;
  
    // Define cube vertex normals
    const cubeNormals = [
        // Front face - all normals point outward from the center
        0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0,
        // Back face
        0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0,
        // Top face
        0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0,
        // Bottom face
        0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0,
        // Right face
        1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0,
        // Left face
        -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0,
    ];
    
    // Create and populate normal buffer
    boxNormalBuffer = renderContext.createBuffer();
    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, boxNormalBuffer);
    renderContext.bufferData(renderContext.ARRAY_BUFFER, new Float32Array(cubeNormals), renderContext.STATIC_DRAW);
    boxNormalBuffer.itemSize = 3;
    boxNormalBuffer.numItems = cubeNormals.length / 3;
  
    // Define cube face indices (triangles)
    const cubeIndices = [
        0, 1, 2, 0, 2, 3,     // Front face
        4, 5, 6, 4, 6, 7,     // Back face
        8, 9, 10, 8, 10, 11,  // Top face
        12, 13, 14, 12, 14, 15, // Bottom face
        16, 17, 18, 16, 18, 19, // Right face
        20, 21, 22, 20, 22, 23  // Left face
    ];
    
    // Create and populate index buffer
    boxIndexBuffer = renderContext.createBuffer();
    renderContext.bindBuffer(renderContext.ELEMENT_ARRAY_BUFFER, boxIndexBuffer);
    renderContext.bufferData(
        renderContext.ELEMENT_ARRAY_BUFFER,
        new Uint16Array(cubeIndices),
        renderContext.STATIC_DRAW
    );
    boxIndexBuffer.itemSize = 1;
    boxIndexBuffer.numItems = cubeIndices.length;
}

/**
 * Render a cube with current transformation and lighting
 */
function renderCube() {
    // Skip rendering if attributes are invalid
    if (vertexPositionAttribute === -1 || vertexNormalAttribute === -1) {
        console.error("Cannot render cube: invalid attribute locations");
        return;
    }

    // Bind and enable vertex position buffer
    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, boxBuffer);
    renderContext.vertexAttribPointer(
        vertexPositionAttribute,
        boxBuffer.itemSize,
        renderContext.FLOAT,
        false, 0, 0
    );
        
    // Bind and enable normal buffer
    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, boxNormalBuffer);
    renderContext.vertexAttribPointer(
        vertexNormalAttribute,
        boxNormalBuffer.itemSize,
        renderContext.FLOAT,
        false, 0, 0
    );

    // Bind index buffer for drawing elements
    renderContext.bindBuffer(renderContext.ELEMENT_ARRAY_BUFFER, boxIndexBuffer);

    // Set uniform values for transformation matrices
    if (modelMatrixUniform) {
        renderContext.uniformMatrix4fv(modelMatrixUniform, false, modelMatrix);
    }
    if (viewMatrixUniform) {
        renderContext.uniformMatrix4fv(viewMatrixUniform, false, viewMatrix);
    }
    if (projectionMatrixUniform) {
        renderContext.uniformMatrix4fv(projectionMatrixUniform, false, projMatrix);
    }
    
    // Set uniform values for lighting
    if (uLightPositionLocation) {
        renderContext.uniform3fv(uLightPositionLocation, lightPos);
    }
    if (uAmbientColorLocation) {
        renderContext.uniform3fv(uAmbientColorLocation, ambientLightColor);
    }
    if (uDiffuseColorLocation) {
        renderContext.uniform3fv(uDiffuseColorLocation, diffuseLightColor);
    }
    if (uSpecularColorLocation) {
        renderContext.uniform3fv(uSpecularColorLocation, specularLightColor);
    }

    // Draw the cube using indexed triangles
    renderContext.drawElements(
        renderContext.TRIANGLES, 
        boxIndexBuffer.numItems, 
        renderContext.UNSIGNED_SHORT, 
        0
    );
}

/**
 * Render the first scene with a blue sphere on a beige cube
 */
function renderScene1() {
    // Set up view matrix (camera position and orientation)
    mat4.identity(viewMatrix);
    viewMatrix = mat4.lookAt(cameraPosition, lookAtPoint, upVector, viewMatrix);

    // Set up perspective projection
    mat4.identity(projMatrix);
    mat4.perspective(50, 1.0, 0.1, 1000, projMatrix);

    // Initialize model matrix for scene objects
    mat4.identity(modelMatrix);
    mat4.identity(normalMatrix);

    // Apply rotation based on user interaction
    modelMatrix = mat4.rotate(modelMatrix, convertToRadians(rotationY1), [0, 1, 0]);
    modelMatrix = mat4.rotate(modelMatrix, convertToRadians(rotationX1), [1, 0, 0]);

    // Apply default orientation adjustments
    modelMatrix = mat4.rotate(modelMatrix, 0.5, [0, 1, 0]);
    modelMatrix = mat4.rotate(modelMatrix, 0.2, [1, 0, 0]);
    modelMatrix = mat4.rotate(modelMatrix, 0.1, [0, 0, 1]);

    // Scale the entire scene
    modelMatrix = mat4.scale(modelMatrix, [1.1, 1.1, 1.1]);
    
    // Center the scene
    modelMatrix = mat4.translate(modelMatrix, [0, -0.1, 0]);

    // Save current transformation state
    pushMatrixToStack(transformStack, modelMatrix);
    
    // Position and scale the sphere
    modelMatrix = mat4.translate(modelMatrix, [0, 0.5, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.5, 0.5, 0.5]);

    // Draw sphere with blue color
    diffuseLightColor = [0, 0.35, 0.6];
    renderSphere();
    
    // Restore transformation state
    modelMatrix = popMatrixFromStack(transformStack);

    // Save current transformation state for cube
    pushMatrixToStack(transformStack, modelMatrix);
    
    // Position and scale the cube
    modelMatrix = mat4.translate(modelMatrix, [0.0, -0.125, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.45, 0.76, 0.5]);

    // Draw cube with beige color
    diffuseLightColor = [0.68, 0.68, 0.49];
    renderCube();
    
    // Restore transformation state
    modelMatrix = popMatrixFromStack(transformStack);
}

/**
 * Render the second scene with stacked spheres and cubes
 */
function renderScene2() {
    // Set up view matrix (camera position and orientation)
    mat4.identity(viewMatrix);
    viewMatrix = mat4.lookAt(cameraPosition, lookAtPoint, upVector, viewMatrix);

    // Set up perspective projection
    mat4.identity(projMatrix);
    mat4.perspective(50, 1.0, 0.1, 1000, projMatrix);

    // Initialize model matrix
    mat4.identity(modelMatrix);

    // Apply rotation based on user interaction
    modelMatrix = mat4.rotate(modelMatrix, convertToRadians(rotationY2), [0, 1, 0]);
    modelMatrix = mat4.rotate(modelMatrix, convertToRadians(rotationX2), [1, 0, 0]);

    // Apply default orientation
    modelMatrix = mat4.rotate(modelMatrix, 0.05, [0, 1, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.95, 0.95, 0.95]);

    // Save base transformation
    pushMatrixToStack(transformStack, modelMatrix);
    
    // Position and scale the base sphere
    modelMatrix = mat4.translate(modelMatrix, [0, -0.45, 0.1]);
    modelMatrix = mat4.scale(modelMatrix, [0.7, 0.7, 0.7]);

    // Draw base sphere with gray color
    diffuseLightColor = [0.73, 0.73, 0.73];
    renderSphere();
    
    // Restore base transformation
    modelMatrix = popMatrixFromStack(transformStack);

    // Save base transformation for first cube
    pushMatrixToStack(transformStack, modelMatrix);
    
    // Position and rotate the first cube
    modelMatrix = mat4.translate(modelMatrix, [-0.36, -0.05, 0.1]);
    modelMatrix = mat4.scale(modelMatrix, [0.4, 0.4, 0.4]);
    modelMatrix = mat4.rotate(modelMatrix, 0.5, [1, 0, 0]);
    modelMatrix = mat4.rotate(modelMatrix, -0.45, [0, 0, 1]);
    modelMatrix = mat4.rotate(modelMatrix, -0.5, [0, 1, 0]);

    // Draw first cube with green color
    diffuseLightColor = [0, 0.52, 0];
    renderCube();
    
    // Restore base transformation
    modelMatrix = popMatrixFromStack(transformStack);

    // Save base transformation for middle sphere
    pushMatrixToStack(transformStack, modelMatrix);
    
    // Position the middle sphere
    modelMatrix = mat4.translate(modelMatrix, [-0.18, 0.24, 0.25]);
    modelMatrix = mat4.scale(modelMatrix, [0.4, 0.4, 0.4]);

    // Draw middle sphere with gray color
    diffuseLightColor = [0.73, 0.73, 0.73];
    renderSphere();
    
    // Restore base transformation
    modelMatrix = popMatrixFromStack(transformStack);

    // Save base transformation for second cube
    pushMatrixToStack(transformStack, modelMatrix);
    
    // Position and rotate the second cube
    modelMatrix = mat4.translate(modelMatrix, [0.095, 0.41, 0.3]);
    modelMatrix = mat4.scale(modelMatrix, [0.25, 0.25, 0.25]);
    modelMatrix = mat4.rotate(modelMatrix, 0.5, [1, 0, 0]);
    modelMatrix = mat4.rotate(modelMatrix, 0.5, [0, 0, 1]);
    modelMatrix = mat4.rotate(modelMatrix, 0.2, [0, 1, 0]);

    // Draw second cube with green color
    diffuseLightColor = [0, 0.52, 0];
    renderCube();
    
    // Restore base transformation
    modelMatrix = popMatrixFromStack(transformStack);

    // Save base transformation for top sphere
    pushMatrixToStack(transformStack, modelMatrix);
    
    // Position the top sphere
    modelMatrix = mat4.translate(modelMatrix, [-0.02, 0.6, 0.4]);
    modelMatrix = mat4.scale(modelMatrix, [0.25, 0.25, 0.25]);

    // Draw top sphere with gray color
    diffuseLightColor = [0.73, 0.73, 0.73];
    renderSphere();
    
    // Restore base transformation
    modelMatrix = popMatrixFromStack(transformStack);
}

/**
 * Render the third scene with a balanced structure of spheres and connecting rods
 */
function renderScene3() {
    // Set up view matrix (camera position and orientation)
    mat4.identity(viewMatrix);
    viewMatrix = mat4.lookAt(cameraPosition, lookAtPoint, upVector, viewMatrix);

    // Set up perspective projection
    mat4.identity(projMatrix);
    mat4.perspective(50, 1.0, 0.1, 1000, projMatrix);

    // Initialize model matrix
    mat4.identity(modelMatrix);

    // Apply rotation based on user interaction
    modelMatrix = mat4.rotate(modelMatrix, convertToRadians(rotationY3), [0, 1, 0]);
    modelMatrix = mat4.rotate(modelMatrix, convertToRadians(rotationX3), [1, 0, 0]);

    // Base (green) sphere
    pushMatrixToStack(transformStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [0, -0.6, 0.1]);
    modelMatrix = mat4.scale(modelMatrix, [0.4, 0.4, 0.4]);

    diffuseLightColor = [0, 0.69, 0.14];
    renderSphere();
    modelMatrix = popMatrixFromStack(transformStack);

    // First connecting rod (red)
    pushMatrixToStack(transformStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [0.01, -0.38, 0.1]);
    modelMatrix = mat4.rotate(modelMatrix, Math.PI / 4, [1, 1, 1]);
    modelMatrix = mat4.rotate(modelMatrix, -0.6, [0, 0, 1]);
    modelMatrix = mat4.rotate(modelMatrix, 0.1, [0, 1, 0]);
    modelMatrix = mat4.rotate(modelMatrix, -0.1, [1, 0, 0]);
    modelMatrix = mat4.scale(modelMatrix, [1.35, 0.03, 0.25]);

    diffuseLightColor = [0.93, 0.04, 0.07];
    renderCube();
    modelMatrix = popMatrixFromStack(transformStack);

    // Left middle sphere (blue)
    pushMatrixToStack(transformStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [-0.35, -0.21, 0.4]);
    modelMatrix = mat4.scale(modelMatrix, [0.3, 0.3, 0.3]);

    diffuseLightColor = [0.26, 0.27, 0.53];
    renderSphere();
    modelMatrix = popMatrixFromStack(transformStack);

    // Right middle sphere (teal)
    pushMatrixToStack(transformStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [0.35, -0.21, -0.2]);
    modelMatrix = mat4.scale(modelMatrix, [0.3, 0.3, 0.3]);

    diffuseLightColor = [0.1, 0.32, 0.3];
    renderSphere();
    modelMatrix = popMatrixFromStack(transformStack);

    // Left upper connecting rod (gold)
    pushMatrixToStack(transformStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [-0.35, -0.07, 0.45]);
    modelMatrix = mat4.rotate(modelMatrix, 3 * Math.PI / 4, [1, 1, 1]);
    modelMatrix = mat4.rotate(modelMatrix, -1.45, [0, 0, 1]);
    modelMatrix = mat4.rotate(modelMatrix, 0.6, [0, 1, 0]);
    modelMatrix = mat4.rotate(modelMatrix, 0.1, [1, 0, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.6, 0.03, 0.3]);

    diffuseLightColor = [0.7, 0.6, 0.0];
    renderCube();
    modelMatrix = popMatrixFromStack(transformStack);

    // Right upper connecting rod (light green)
    pushMatrixToStack(transformStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [0.35, -0.07, -0.2]);
    modelMatrix = mat4.rotate(modelMatrix, 3 * Math.PI / 4, [1, 1, 1]);
    modelMatrix = mat4.rotate(modelMatrix, -1.45, [0, 0, 1]);
    modelMatrix = mat4.rotate(modelMatrix, 0.6, [0, 1, 0]);
    modelMatrix = mat4.rotate(modelMatrix, 0.1, [1, 0, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.6, 0.03, 0.3]);

    diffuseLightColor = [0.18, 0.62, 0.0];
    renderCube();
    modelMatrix = popMatrixFromStack(transformStack);

    // Left top sphere (purple)
    pushMatrixToStack(transformStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [-0.35, 0.1, 0.4]);
    modelMatrix = mat4.scale(modelMatrix, [0.3, 0.3, 0.3]);

    diffuseLightColor = [0.69, 0, 0.69];
    renderSphere();
    modelMatrix = popMatrixFromStack(transformStack);

    // Right top sphere (brown)
    pushMatrixToStack(transformStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [0.35, 0.1, -0.2]);
    modelMatrix = mat4.scale(modelMatrix, [0.3, 0.3, 0.3]);

    diffuseLightColor = [0.65, 0.47, 0.12];
    renderSphere();
    modelMatrix = popMatrixFromStack(transformStack);

    // Top connecting rod (red)
    pushMatrixToStack(transformStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [0.01, 0.265, 0.1]);
    modelMatrix = mat4.rotate(modelMatrix, Math.PI / 4, [1, 1, 1]);
    modelMatrix = mat4.rotate(modelMatrix, -0.6, [0, 0, 1]);
    modelMatrix = mat4.rotate(modelMatrix, 0.12, [0, 1, 0]);
    modelMatrix = mat4.rotate(modelMatrix, -0.25, [1, 0, 0]);
    modelMatrix = mat4.scale(modelMatrix, [1.35, 0.03, 0.25]);

    diffuseLightColor = [0.93, 0.04, 0.07];
    renderCube();
    modelMatrix = popMatrixFromStack(transformStack);

    // Final top sphere (silver)
    pushMatrixToStack(transformStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [0, 0.48, 0.1]);
    modelMatrix = mat4.scale(modelMatrix, [0.4, 0.4, 0.4]);

    diffuseLightColor = [0.54, 0.54, 0.67];
    renderSphere();
    modelMatrix = popMatrixFromStack(transformStack);
}

/**
 * Main rendering function that draws all three scenes
 * with different shading techniques
 */
function renderAllScenes() {
    // Enable scissor test for multiple viewport rendering
    renderContext.enable(renderContext.SCISSOR_TEST);

    ////////////////////////////////////////
    // Left viewport - Flat Shading
    let currentProgram = flatShaderProgram;
    renderContext.useProgram(currentProgram);

    // Setup viewport and clear it
    renderContext.viewport(0, 0, 400, 400);
    renderContext.scissor(0, 0, 400, 400);
    renderContext.clearColor(0.85, 0.85, 0.95, 1.0);
    renderContext.clear(renderContext.COLOR_BUFFER_BIT | renderContext.DEPTH_BUFFER_BIT);

    // Validate and set up attributes
    if (validateAttributeLocations(currentProgram)) {
        // Create geometry buffers if not already created
        createSphereBuffers();
        createCubeBuffers();

        // Enable depth testing and render the scene
        renderContext.enable(renderContext.DEPTH_TEST);
        renderScene1();
    } else {
        console.error("Failed to validate flat shader attributes");
    }

    ////////////////////////////////////////
    // Middle viewport - Gouraud (Per-Vertex) Shading
    currentProgram = gouraudShaderProgram;
    renderContext.useProgram(currentProgram);

    // Setup viewport and clear it
    renderContext.viewport(400, 0, 400, 400);
    renderContext.scissor(400, 0, 400, 400);
    renderContext.clearColor(0.95, 0.85, 0.85, 1.0);
    renderContext.clear(renderContext.COLOR_BUFFER_BIT | renderContext.DEPTH_BUFFER_BIT);

    // Validate and set up attributes
    if (validateAttributeLocations(currentProgram)) {
        // Create geometry buffers if not already created
        createSphereBuffers();
        createCubeBuffers();

        // Enable depth testing and render the scene
        renderContext.enable(renderContext.DEPTH_TEST);
        renderScene2();
    } else {
        console.error("Failed to validate Gouraud shader attributes");
    }

    ////////////////////////////////////////
    // Right viewport - Phong (Per-Fragment) Shading
    currentProgram = phongShaderProgram;
    renderContext.useProgram(currentProgram);

    // Setup viewport and clear it
    renderContext.viewport(800, 0, 400, 400);
    renderContext.scissor(800, 0, 400, 400);
    renderContext.clearColor(0.85, 0.95, 0.85, 1.0);
    renderContext.clear(renderContext.COLOR_BUFFER_BIT | renderContext.DEPTH_BUFFER_BIT);

    // Validate and set up attributes
    if (validateAttributeLocations(currentProgram)) {
        // Create geometry buffers if not already created
        createSphereBuffers();
        createCubeBuffers();

        // Enable depth testing and render the scene
        renderContext.enable(renderContext.DEPTH_TEST);
        renderScene3();
    } else {
        console.error("Failed to validate Phong shader attributes");
    }
}

/**
 * Mouse down event handler
 * @param {MouseEvent} event - Mouse event
 */
function handleMouseDown(event) {
    // Add event listeners for mouse movement and release
    document.addEventListener("mousemove", handleMouseMove, false);
    document.addEventListener("mouseup", handleMouseUp, false);
    document.addEventListener("mouseout", handleMouseOut, false);

    // Check if mouse is within canvas boundaries
    if (
        event.layerX <= displayCanvas.width &&
        event.layerX >= 0 &&
        event.layerY <= displayCanvas.height &&
        event.layerY >= 0
    ) {
        // Record mouse position
        lastMouseX = event.clientX;
        lastMouseY = displayCanvas.height - event.clientY;
        
        // Determine which viewport was clicked
        const validYRange = lastMouseY <= 300 && lastMouseY >= -100;
        if (lastMouseX >= 50 && lastMouseX <= 450 && validYRange) {
            activeViewport = 1; // Left viewport
        } else if (lastMouseX >= 450 && lastMouseX <= 850 && validYRange) {
            activeViewport = 2; // Middle viewport
        } else if (lastMouseX >= 850 && lastMouseX <= 1250 && validYRange) {
            activeViewport = 3; // Right viewport
        }
    }
}

/**
 * Mouse move event handler for rotation
 * @param {MouseEvent} event - Mouse event
 */
function handleMouseMove(event) {
    // Calculate mouse movement delta
    const currentMouseX = event.clientX;
    const deltaX = currentMouseX - lastMouseX;
    lastMouseX = currentMouseX;

    const currentMouseY = displayCanvas.height - event.clientY;
    const deltaY = currentMouseY - lastMouseY;
    lastMouseY = currentMouseY;

    // Check which viewport is active and apply rotation
    const validYRange = currentMouseY <= 300 && currentMouseY >= -100;
    
    if (currentMouseX >= 50 && currentMouseX <= 450 && validYRange && activeViewport == 1) {
        // Update rotation for left viewport (scene 1)
        rotationY1 = rotationY1 + deltaX / 5;
        rotationX1 = rotationX1 - deltaY / 5;
    }
    else if (currentMouseX >= 450 && currentMouseX <= 850 && validYRange && activeViewport == 2) {
        // Update rotation for middle viewport (scene 2)
        rotationY2 = rotationY2 + deltaX / 5;
        rotationX2 = rotationX2 - deltaY / 5;
    }
    else if (currentMouseX >= 850 && currentMouseX <= 1250 && validYRange && activeViewport == 3) {
        // Update rotation for right viewport (scene 3)
        rotationY3 = rotationY3 + deltaX / 5;
        rotationX3 = rotationX3 - deltaY / 5;
    }
    
    // Redraw the scene with updated rotations
    renderAllScenes();
}

/**
 * Mouse up event handler
 * @param {MouseEvent} event - Mouse event
 */
function handleMouseUp(event) {
    // Remove event listeners when mouse button is released
    document.removeEventListener("mousemove", handleMouseMove, false);
    document.removeEventListener("mouseup", handleMouseUp, false);
    document.removeEventListener("mouseout", handleMouseOut, false);
}

/**
 * Mouse out event handler
 * @param {MouseEvent} event - Mouse event
 */
function handleMouseOut(event) {
    // Remove event listeners when mouse leaves the window
    document.removeEventListener("mousemove", handleMouseMove, false);
    document.removeEventListener("mouseup", handleMouseUp, false);
    document.removeEventListener("mouseout", handleMouseOut, false);
}

/**
 * Initialize WebGL and start the application
 * This is the entry point called from HTML
 */
function initializeWebGL() {
    // Get canvas element and register mouse event handler
    displayCanvas = document.getElementById("assn2");
    document.addEventListener("mousedown", handleMouseDown, false);

    // Set up light position slider
    const lightSlider = document.getElementById('light-slider');
    let lightXPosition = parseFloat(lightSlider.value);

    // Update light position when slider changes
    lightSlider.addEventListener('input', (event) => {
        lightXPosition = parseFloat(event.target.value);
        lightPos = [lightXPosition, 3.0, 4.0];
        renderAllScenes();
    });

    // Set up camera position slider
    const cameraSlider = document.getElementById('camera-slider');
    let cameraZPosition = parseFloat(cameraSlider.value);

    // Update camera position when slider changes
    cameraSlider.addEventListener('input', (event) => {
        cameraZPosition = parseFloat(event.target.value);
        cameraPosition = [0.0, 0.0, cameraZPosition];
        renderAllScenes();
    });

    // Initialize WebGL rendering context
    setupWebGL(displayCanvas);
    if (!renderContext) {
        console.error("Failed to initialize WebGL");
        return;
    }

    // Create shader programs for different shading techniques
    flatShaderProgram = createShaderProgram(flatVertexShaderSource, flatFragmentShaderSource);
    gouraudShaderProgram = createShaderProgram(gouraudVertexShaderSource, gouraudFragmentShaderSource);
    phongShaderProgram = createShaderProgram(phongVertexShaderSource, phongFragmentShaderSource);

    // Check if shader programs were created successfully
    if (!flatShaderProgram || !gouraudShaderProgram || !phongShaderProgram) {
        console.error("Failed to create one or more shader programs");
        return;
    }

    // Render the initial scene
    renderAllScenes();
}