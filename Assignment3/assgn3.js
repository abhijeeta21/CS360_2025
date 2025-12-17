/////////////////////////////////////////

// Core rendering variables
let renderContext;
let displayCanvas;
let transformStack = [];

// Rotation tracking
let rotationZ = 0.0;
let rotationY = 0.0;

// Mouse interaction tracking
let lastMouseX = 0;
let lastMouseY = 0;
let isDragging = false;

// Shader attribute locations
let attribPositionLoc;
let attribNormalLoc;
let attribTexCoordLoc;

// Shader uniform locations
let uniformViewMatLoc;
let uniformModelMatLoc;
let uniformProjMatLoc;
let uniformWorldNormalMatLoc;

// Model buffers
let modelVertexBuffer;
let modelNormalBuffer;
let modelIndexBuffer;
let modelTexCoordBuffer;

// Cube geometry buffers
let cubeVertexBuffer;
let cubeIndexBuffer;
let cubeNormalBuffer;
let cubeTexCoordBuffer;

// Sphere geometry buffers
let sphereVertexBuffer;
let sphereIndexBuffer;
let sphereNormalBuffer;
let sphereTexCoordBuffer;

// Sphere geometry data
let sphereVertices = [];
let sphereIndices = [];
let sphereNormals = [];
let sphereTexCoords = [];

// Lighting parameters
let lightSource = [-1, 2.5, 4];
let ambientLightColor = [1, 1, 1];
let diffuseMaterialColor = [0.5, 0.5, 0.5];
let specularMaterialColor = [1.0, 1.0, 1.0];

// Environment mapping
let envMapTexture;
let uniformCubeMapLoc;

// Transformation matrices
let viewMatrix = mat4.create();
let modelMatrix = mat4.create();
let projMatrix = mat4.create();
let worldNormalMatrix = mat4.create();

// Camera parameters
let cameraPos = [1.5, 1.3, 3.2];
let defaultCameraPos = [1.5, 0.8, 3.2];

// Lighting uniform locations
let uniformEyePosLoc;
let uniformLightPosLoc;

// Asset paths
let modelJsonPath = "./texture_and_other_files/teapot.json";

// Environment mapping paths
let skyboxPath = "./texture_and_other_files/Field/";
let posXImg, posYImg, posZImg, negXImg, negYImg, negZImg;

let posXFile = skyboxPath.concat("posx.jpg");
let posYFile = skyboxPath.concat("posy.jpg");
let posZFile = skyboxPath.concat("posz.jpg");
let negXFile = skyboxPath.concat("negx.jpg");
let negYFile = skyboxPath.concat("negy.jpg");
let negZFile = skyboxPath.concat("negz.jpg");

// Texture locations and objects
let uniformTexture2DLoc;
let woodTextureObj;
let earthTextureObj;
let fenceTextureObj;

let useFence = 0;
let woodTexturePath = "./texture_and_other_files/wood_texture.jpg";
let earthTexturePath = "./texture_and_other_files/earthmap.jpg";
let fenceTexturePath = "./texture_and_other_files/fence_alpha.png";

// Animation variables
let animationFrame;
let animationHandler;
let isAnimationActive = false;
let cameraAngle = 0.0;

////////////////////////////////////////////////////////////////////

// Shader code for materials and environment mapping
const vertexShaderSource = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
in vec2 aTexCoords;

uniform mat4 uMMatrix;
uniform mat4 uPMatrix;
uniform mat4 uVMatrix;
uniform mat4 uWNMatrix;

out vec3 v_worldPosition;
out vec3 v_worldNormal;

out vec3 vPosEyeSpace;
out vec3 normalEyeSpace;

out vec3 L;
out vec3 V;

uniform vec3 uLightPosition;

out vec2 fragTexCoord;

void main() {
    mat4 projectionModelView = uPMatrix * uVMatrix * uMMatrix;
    gl_Position =  projectionModelView * vec4(aPosition, 1.0);

    v_worldPosition = mat3(uMMatrix) * aPosition;
    v_worldNormal = mat3(uWNMatrix) * aNormal;
    gl_PointSize = 1.0;
    vPosEyeSpace = (uVMatrix * uMMatrix * vec4(aPosition, 1.0)).xyz;

    normalEyeSpace = normalize(mat3(uVMatrix * uMMatrix) * aNormal);
    L = normalize(uLightPosition - vPosEyeSpace);
    V = normalize(-vPosEyeSpace);
    fragTexCoord = aTexCoords;
}`;

const fragmentShaderSource = `#version 300 es
precision mediump float;

uniform samplerCube cubeMap;

in vec3 v_worldPosition;
in vec3 v_worldNormal;
in vec3 normalEyeSpace;
in vec3 L;
in vec3 V;
in vec3 vPosEyeSpace;
in vec2 fragTexCoord;

uniform vec3 eyePos;


uniform vec3 uAmbientColor;
uniform vec3 objColor;
uniform vec3 uSpecularColor;

uniform sampler2D imageTexture;

uniform float uReflectionFactor;     // Reflection factor
uniform bool uRefract;   // whether to refract light
uniform int ufence; // whether to draw fence
out vec4 fragColor;

void main() {
    // cubemap color calculation
    vec3 eyeToSurfaceDir = normalize(v_worldPosition - eyePos);
    vec3 worldNormal = normalize(v_worldNormal);

    // calculate reflection vector
    vec3 directionReflection = reflect(eyeToSurfaceDir, worldNormal);

    // Calculate refraction vector
    vec3 refractVector = refract(eyeToSurfaceDir, worldNormal, 0.82);

    vec4 cubeMapReflectColor = vec4(0,0,0,0);
    cubeMapReflectColor = uRefract ? texture(cubeMap, refractVector) : texture(cubeMap, directionReflection);
    // Phong Shading
    vec3 reflectionVector = normalize(-reflect(L, normalEyeSpace));

    float diffuse = max(dot(normalEyeSpace, L), 0.0);
    float specular = pow(max(dot(reflectionVector, V), 0.0), 24.0);
    float ambient = 0.15;
    vec3 fColor = uAmbientColor * ambient + objColor * diffuse + uSpecularColor * specular;
    
    // look up texture color
    vec4 textureColor =  texture(imageTexture, fragTexCoord); 
    if (ufence == 1 ){
    if (textureColor.a <= 0.01) {discard;}
    }
    textureColor += vec4(fColor, 1.0);
    vec4 refColor = cubeMapReflectColor+vec4(fColor, 1.0);

    // Blending texture mapping and reflection mapping
    fragColor = textureColor * (1.0 - uReflectionFactor) + refColor * uReflectionFactor;
   
}`;
//////////////////////////////////////////////////////////////

function createVertexShader(shaderCode) {
    const shaderObj = renderContext.createShader(renderContext.VERTEX_SHADER);
    renderContext.shaderSource(shaderObj, shaderCode);
    renderContext.compileShader(shaderObj);
    
    if (!renderContext.getShaderParameter(shaderObj, renderContext.COMPILE_STATUS)) {
        alert(renderContext.getShaderInfoLog(shaderObj));
        return null;
    }
    return shaderObj;
}

function createFragmentShader(shaderCode) {
    const shaderObj = renderContext.createShader(renderContext.FRAGMENT_SHADER);
    renderContext.shaderSource(shaderObj, shaderCode);
    renderContext.compileShader(shaderObj);
    
    if (!renderContext.getShaderParameter(shaderObj, renderContext.COMPILE_STATUS)) {
        alert(renderContext.getShaderInfoLog(shaderObj));
        return null;
    }
    return shaderObj;
}

function setupShaderProgram(vertexCode, fragmentCode) {
    const program = renderContext.createProgram();

    const vShader = createVertexShader(vertexCode);
    const fShader = createFragmentShader(fragmentCode);

    renderContext.attachShader(program, vShader);
    renderContext.attachShader(program, fShader);
    renderContext.linkProgram(program);

    if (!renderContext.getProgramParameter(program, renderContext.LINK_STATUS)) {
        console.log(renderContext.getShaderInfoLog(vShader));
        console.log(renderContext.getShaderInfoLog(fShader));
    }

    renderContext.useProgram(program);
    return program;
}

function setupGL(canvasElement) {
    try {
        renderContext = canvasElement.getContext("webgl2");
        renderContext.viewportWidth = canvasElement.width;
        renderContext.viewportHeight = canvasElement.height;
    } catch (e) { }
    
    if (!renderContext) {
        alert("WebGL initialization failed");
    }
}

function convertToRadians(angleInDegrees) {
    return (angleInDegrees * Math.PI) / 180;
}

function saveTransform(stack, matrix) {
    const duplicate = mat4.create(matrix);
    stack.push(duplicate);
}

function restoreTransform(stack) {
    if (stack.length > 0) return stack.pop();
    else console.log("Transform stack is empty!");
}

function applyUniforms(color) {
    renderContext.uniformMatrix4fv(uniformModelMatLoc, false, modelMatrix);
    renderContext.uniformMatrix4fv(uniformViewMatLoc, false, viewMatrix);
    renderContext.uniformMatrix4fv(uniformProjMatLoc, false, projMatrix);
    worldNormalMatrix = mat4.transpose(mat4.inverse(modelMatrix));
    renderContext.uniformMatrix4fv(uniformWorldNormalMatLoc, false, worldNormalMatrix);

    renderContext.uniform3fv(uniformEyePosLoc, cameraPos);
    renderContext.uniform3fv(uniformLightPosLoc, lightSource);

    renderContext.uniform3fv(uniformAmbientColorLoc, color);
    renderContext.uniform3fv(uniformDiffuseColorLoc, color);
    renderContext.uniform3fv(uniformSpecularColorLoc, specularMaterialColor);
}

function configureAttributes() {
    attribPositionLoc = renderContext.getAttribLocation(shaderProgram, "aPosition");
    attribNormalLoc = renderContext.getAttribLocation(shaderProgram, "aNormal");
    attribTexCoordLoc = renderContext.getAttribLocation(shaderProgram, "aTexCoords");

    uniformModelMatLoc = renderContext.getUniformLocation(shaderProgram, "uMMatrix");
    uniformProjMatLoc = renderContext.getUniformLocation(shaderProgram, "uPMatrix");
    uniformViewMatLoc = renderContext.getUniformLocation(shaderProgram, "uVMatrix");
    uniformWorldNormalMatLoc = renderContext.getUniformLocation(shaderProgram, "uWNMatrix");
    uniformEyePosLoc = renderContext.getUniformLocation(shaderProgram, "eyePos");
    uniformLightPosLoc = renderContext.getUniformLocation(shaderProgram, 'uLightPosition');
    uniformAmbientColorLoc = renderContext.getUniformLocation(shaderProgram, 'uAmbientColor');
    uniformDiffuseColorLoc = renderContext.getUniformLocation(shaderProgram, 'objColor');
    uniformSpecularColorLoc = renderContext.getUniformLocation(shaderProgram, 'uSpecularColor');

    reflectionStrengthLoc = renderContext.getUniformLocation(shaderProgram, 'uReflectionFactor');
    refractionEnabledLoc = renderContext.getUniformLocation(shaderProgram, 'uRefract');
    fenceEnabledLoc = renderContext.getUniformLocation(shaderProgram, 'ufence');
    
    renderContext.enableVertexAttribArray(attribPositionLoc);
    renderContext.enableVertexAttribArray(attribNormalLoc);
    renderContext.enableVertexAttribArray(attribTexCoordLoc);
}

// Camera rotation implementation
function updateCameraPosition() {
    const cosVal = Math.cos(convertToRadians(cameraAngle));
    const sinVal = Math.sin(convertToRadians(cameraAngle));

    cameraPos[0] = defaultCameraPos[0] * cosVal - defaultCameraPos[2] * sinVal;
    cameraPos[2] = defaultCameraPos[0] * sinVal + defaultCameraPos[2] * cosVal;

    mat4.lookAt(cameraPos, [0, 0, 0], [0, 1, 0], viewMatrix);
}

// Environment mapping implementation
function setupEnvironmentMap() {
    const faceDefinitions = [
        {
            target: renderContext.TEXTURE_CUBE_MAP_POSITIVE_X,
            url: posXFile,
        },
        {
            target: renderContext.TEXTURE_CUBE_MAP_NEGATIVE_X,
            url: negXFile,
        },
        {
            target: renderContext.TEXTURE_CUBE_MAP_POSITIVE_Y,
            url: posYFile,
        },
        {
            target: renderContext.TEXTURE_CUBE_MAP_NEGATIVE_Y,
            url: negYFile,
        },
        {
            target: renderContext.TEXTURE_CUBE_MAP_POSITIVE_Z,
            url: posZFile,
        },
        {
            target: renderContext.TEXTURE_CUBE_MAP_NEGATIVE_Z,
            url: negZFile,
        },
    ]
    
    envMapTexture = renderContext.createTexture();
    renderContext.bindTexture(renderContext.TEXTURE_CUBE_MAP, envMapTexture);
    
    let loadedFaces = 0;
    faceDefinitions.forEach((face) => {
        const { target, url } = face;

        const level = 0;
        const internalFormat = renderContext.RGBA;
        const size = 512;
        const format = renderContext.RGBA;
        const type = renderContext.UNSIGNED_BYTE;

        renderContext.texImage2D(target, level, internalFormat, size, size, 0, format, type, null);

        const textureImg = new Image();
        textureImg.src = url;
        textureImg.addEventListener('load', function () {
            renderContext.bindTexture(renderContext.TEXTURE_CUBE_MAP, envMapTexture);
            renderContext.texImage2D(target, level, internalFormat, format, type, textureImg);
            loadedFaces++;
            
            if (loadedFaces == 6) {
                renderContext.generateMipmap(renderContext.TEXTURE_CUBE_MAP);
                renderContext.texParameteri(renderContext.TEXTURE_CUBE_MAP, 
                                      renderContext.TEXTURE_MIN_FILTER, 
                                      renderContext.LINEAR_MIPMAP_LINEAR);
            }
        });
    });
    renderContext.bindTexture(renderContext.TEXTURE_CUBE_MAP, null);
}

// 2D Texture setup
function createTextureFromImage(texturePath) {
    const textureObj = renderContext.createTexture();
    textureObj.image = new Image();
    textureObj.image.src = texturePath;
    textureObj.image.onload = function() {
        handleLoadedTexture(textureObj, texturePath);
    };
    return textureObj;
}

function handleLoadedTexture(texture, texturePath) {
    renderContext.bindTexture(renderContext.TEXTURE_2D, texture);
    
    if (texturePath === fenceTexturePath) {
        renderContext.texImage2D(renderContext.TEXTURE_2D, 0, renderContext.RGBA, 
                          renderContext.RGBA, renderContext.UNSIGNED_BYTE, texture.image);
    } else {
        renderContext.texImage2D(
            renderContext.TEXTURE_2D,
            0,
            renderContext.RGB,
            renderContext.RGB,
            renderContext.UNSIGNED_BYTE,
            texture.image
        );
    }
    
    renderContext.generateMipmap(renderContext.TEXTURE_2D);
    renderContext.texParameteri(renderContext.TEXTURE_2D, 
                         renderContext.TEXTURE_MAG_FILTER, 
                         renderContext.LINEAR);
    renderContext.texParameteri(
        renderContext.TEXTURE_2D,
        renderContext.TEXTURE_MIN_FILTER,
        renderContext.LINEAR_MIPMAP_LINEAR
    );

    renderScene();
    renderContext.bindTexture(renderContext.TEXTURE_2D, null);
}

// Load model data
function loadModelData() {
    const request = new XMLHttpRequest();
    request.open("GET", modelJsonPath);
    request.overrideMimeType("application/json");
    request.onreadystatechange = function () {
        if (request.readyState == 4) {
            processModelData(JSON.parse(request.responseText));
        }
    };
    request.send();
}

function processModelData(modelData) {
    modelVertexBuffer = renderContext.createBuffer();
    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, modelVertexBuffer);
    renderContext.bufferData(
        renderContext.ARRAY_BUFFER,
        new Float32Array(modelData.vertexPositions),
        renderContext.STATIC_DRAW
    );
    modelVertexBuffer.itemSize = 3;
    modelVertexBuffer.numItems = modelData.vertexPositions.length / 3;

    modelNormalBuffer = renderContext.createBuffer();
    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, modelNormalBuffer);
    renderContext.bufferData(
        renderContext.ARRAY_BUFFER,
        new Float32Array(modelData.vertexNormals),
        renderContext.STATIC_DRAW
    );
    modelNormalBuffer.itemSize = 3;
    modelNormalBuffer.numItems = modelData.vertexNormals.length / 3;

    modelTexCoordBuffer = renderContext.createBuffer();
    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, modelTexCoordBuffer);
    renderContext.bufferData(
        renderContext.ARRAY_BUFFER,
        new Float32Array(modelData.vertexTextureCoords),
        renderContext.STATIC_DRAW
    );
    modelTexCoordBuffer.itemSize = 2;
    modelTexCoordBuffer.numItems = modelData.vertexTextureCoords.length / 2;

    modelIndexBuffer = renderContext.createBuffer();
    renderContext.bindBuffer(renderContext.ELEMENT_ARRAY_BUFFER, modelIndexBuffer);
    renderContext.bufferData(
        renderContext.ELEMENT_ARRAY_BUFFER,
        new Uint32Array(modelData.indices),
        renderContext.STATIC_DRAW
    );
    modelIndexBuffer.itemSize = 1;
    modelIndexBuffer.numItems = modelData.indices.length;

    renderScene();
}

function renderTeapotModel(materialColor) {
    if (!modelVertexBuffer || !modelNormalBuffer || !modelIndexBuffer) return;
    
    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, modelVertexBuffer);
    renderContext.vertexAttribPointer(
        attribPositionLoc,
        modelVertexBuffer.itemSize,
        renderContext.FLOAT,
        false,
        0,
        0
    );

    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, modelNormalBuffer);
    renderContext.vertexAttribPointer(
        attribNormalLoc,
        modelNormalBuffer.itemSize,
        renderContext.FLOAT,
        false,
        0,
        0
    );

    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, modelTexCoordBuffer);
    renderContext.vertexAttribPointer(
        attribTexCoordLoc,
        modelTexCoordBuffer.itemSize,
        renderContext.FLOAT,
        false,
        0,
        0
    );

    renderContext.bindBuffer(renderContext.ELEMENT_ARRAY_BUFFER, modelIndexBuffer);

    applyUniforms(materialColor);
    renderContext.uniform1f(reflectionStrengthLoc, 1.0);
    renderContext.uniform1i(refractionEnabledLoc, 0);

    renderContext.drawElements(
        renderContext.TRIANGLES,
        modelIndexBuffer.numItems,
        renderContext.UNSIGNED_INT,
        0
    );
}

// Sphere creation and rendering
function createSphereGeometry(slices, stacks, radius) {
    for (let i = 0; i <= slices; i++) {
        const theta = (i * Math.PI) / slices;
        const sinTheta = Math.sin(theta);
        const cosTheta = Math.cos(theta);

        for (let j = 0; j <= stacks; j++) {
            const phi = (j * 2 * Math.PI) / stacks;
            const sinPhi = Math.sin(phi);
            const cosPhi = Math.cos(phi);

            const x = cosPhi * sinTheta;
            const y = cosTheta;
            const z = sinPhi * sinTheta;
            
            const u = 1 - j / stacks;
            const v = 1 - i / slices;

            sphereVertices.push(radius * x, radius * y, radius * z);
            sphereNormals.push(x, y, z);
            sphereTexCoords.push(u, v);
        }
    }

    // Create triangle indices
    for (let i = 0; i < slices; i++) {
        for (let j = 0; j < stacks; j++) {
            const idx1 = i * (stacks + 1) + j;
            const idx2 = idx1 + stacks + 1;

            sphereIndices.push(idx1, idx2, idx1 + 1);
            sphereIndices.push(idx2, idx2 + 1, idx1 + 1);
        }
    }
}

function setupSphereBuffers() {
    const slices = 50;
    const stacks = 50;
    const radius = 0.5;

    createSphereGeometry(slices, stacks, radius);

    // Create vertex buffer
    sphereVertexBuffer = renderContext.createBuffer();
    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, sphereVertexBuffer);
    renderContext.bufferData(
        renderContext.ARRAY_BUFFER, 
        new Float32Array(sphereVertices), 
        renderContext.STATIC_DRAW
    );
    sphereVertexBuffer.itemSize = 3;
    sphereVertexBuffer.numItems = sphereVertices.length / 3;

    // Create index buffer
    sphereIndexBuffer = renderContext.createBuffer();
    renderContext.bindBuffer(renderContext.ELEMENT_ARRAY_BUFFER, sphereIndexBuffer);
    renderContext.bufferData(
        renderContext.ELEMENT_ARRAY_BUFFER,
        new Uint32Array(sphereIndices),
        renderContext.STATIC_DRAW
    );
    sphereIndexBuffer.itemSize = 1;
    sphereIndexBuffer.numItems = sphereIndices.length;

    // Create normal buffer
    sphereNormalBuffer = renderContext.createBuffer();
    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, sphereNormalBuffer);
    renderContext.bufferData(
        renderContext.ARRAY_BUFFER,
        new Float32Array(sphereNormals),
        renderContext.STATIC_DRAW
    );
    sphereNormalBuffer.itemSize = 3;
    sphereNormalBuffer.numItems = sphereNormals.length / 3;

    // Create texture coordinate buffer
    sphereTexCoordBuffer = renderContext.createBuffer();
    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, sphereTexCoordBuffer);
    renderContext.bufferData(
        renderContext.ARRAY_BUFFER,
        new Float32Array(sphereTexCoords),
        renderContext.STATIC_DRAW
    );
    sphereTexCoordBuffer.itemSize = 2;
    sphereTexCoordBuffer.numItems = sphereTexCoords.length / 2;
}

function renderSphere(materialColor, useTexture, textureObj, textureUnit = renderContext.TEXTURE1, unitIndex = 1) {
    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, sphereVertexBuffer);
    renderContext.vertexAttribPointer(
        attribPositionLoc, 
        sphereVertexBuffer.itemSize, 
        renderContext.FLOAT, 
        false, 
        0, 
        0
    );

    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, sphereNormalBuffer);
    renderContext.vertexAttribPointer(
        attribNormalLoc, 
        sphereNormalBuffer.itemSize, 
        renderContext.FLOAT, 
        false, 
        0, 
        0
    );

    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, sphereTexCoordBuffer);
    renderContext.vertexAttribPointer(
        attribTexCoordLoc, 
        sphereTexCoordBuffer.itemSize, 
        renderContext.FLOAT, 
        false, 
        0, 
        0
    );

    renderContext.bindBuffer(renderContext.ELEMENT_ARRAY_BUFFER, sphereIndexBuffer);

    applyUniforms(materialColor);

    // Set up texture mapping
    renderContext.activeTexture(renderContext.TEXTURE0);
    renderContext.bindTexture(renderContext.TEXTURE_CUBE_MAP, envMapTexture);
    renderContext.uniform1i(uniformCubeMapLoc, 0);

    if (useTexture === 1) {
        renderContext.activeTexture(textureUnit);
        renderContext.bindTexture(renderContext.TEXTURE_2D, textureObj);
        renderContext.uniform1i(uniformTexture2DLoc, unitIndex);
        renderContext.uniform1f(reflectionStrengthLoc, 0.0);
    } else {
        renderContext.uniform1f(reflectionStrengthLoc, 1.0);
    }
    
    renderContext.uniform1i(refractionEnabledLoc, 0);

    renderContext.drawElements(
        renderContext.TRIANGLES,
        sphereIndexBuffer.numItems,
        renderContext.UNSIGNED_INT,
        0
    );
}

// Cube creation and rendering
function setupCubeBuffers() {
    const vertices = [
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
    
    cubeVertexBuffer = renderContext.createBuffer();
    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, cubeVertexBuffer);
    renderContext.bufferData(renderContext.ARRAY_BUFFER, new Float32Array(vertices), renderContext.STATIC_DRAW);
    cubeVertexBuffer.itemSize = 3;
    cubeVertexBuffer.numItems = vertices.length / 3;

    const normals = [
        // Front face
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
    
    cubeNormalBuffer = renderContext.createBuffer();
    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, cubeNormalBuffer);
    renderContext.bufferData(renderContext.ARRAY_BUFFER, new Float32Array(normals), renderContext.STATIC_DRAW);
    cubeNormalBuffer.itemSize = 3;
    cubeNormalBuffer.numItems = normals.length / 3;

    const texCoords = [
        // Front face
        0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
        // Back face
        0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
        // Top face
        0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
        // Bottom face
        0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
        // Right face
        0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
        // Left face
        0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
    ];
    
    cubeTexCoordBuffer = renderContext.createBuffer();
    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, cubeTexCoordBuffer);
    renderContext.bufferData(renderContext.ARRAY_BUFFER, new Float32Array(texCoords), renderContext.STATIC_DRAW);
    cubeTexCoordBuffer.itemSize = 2;
    cubeTexCoordBuffer.numItems = texCoords.length / 2;

    const indices = [
        0, 1, 2, 0, 2, 3, // Front face
        4, 5, 6, 4, 6, 7, // Back face
        8, 9, 10, 8, 10, 11, // Top face
        12, 13, 14, 12, 14, 15, // Bottom face
        16, 17, 18, 16, 18, 19, // Right face
        20, 21, 22, 20, 22, 23, // Left face
    ];
    
    cubeIndexBuffer = renderContext.createBuffer();
    renderContext.bindBuffer(renderContext.ELEMENT_ARRAY_BUFFER, cubeIndexBuffer);
    renderContext.bufferData(
        renderContext.ELEMENT_ARRAY_BUFFER,
        new Uint16Array(indices),
        renderContext.STATIC_DRAW
    );
    cubeIndexBuffer.itemSize = 1;
    cubeIndexBuffer.numItems = indices.length;
}

function renderCube(materialColor, useTexture, useRefraction, textureUnit = renderContext.TEXTURE1, 
                  unitIndex = 1, textureObj = woodTextureObj, enableFence = 0) {
    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, cubeVertexBuffer);
    renderContext.vertexAttribPointer(
        attribPositionLoc, 
        cubeVertexBuffer.itemSize, 
        renderContext.FLOAT, 
        false, 
        0, 
        0
    );

    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, cubeNormalBuffer);
    renderContext.vertexAttribPointer(
        attribNormalLoc, 
        cubeNormalBuffer.itemSize, 
        renderContext.FLOAT, 
        false, 
        0, 
        0
    );

    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, cubeTexCoordBuffer);
    renderContext.vertexAttribPointer(
        attribTexCoordLoc, 
        cubeTexCoordBuffer.itemSize, 
        renderContext.FLOAT, 
        false, 
        0, 
        0
    );

    renderContext.bindBuffer(renderContext.ELEMENT_ARRAY_BUFFER, cubeIndexBuffer);

    applyUniforms(materialColor);

    renderContext.activeTexture(textureUnit);
    renderContext.uniform1i(uniformTexture2DLoc, unitIndex);
    renderContext.uniform1i(fenceEnabledLoc, enableFence);
    
    if (useTexture > 0) {
        renderContext.bindTexture(renderContext.TEXTURE_2D, textureObj);
        renderContext.uniform1f(reflectionStrengthLoc, 0.0);
    } else {
        renderContext.bindTexture(renderContext.TEXTURE_2D, null);
        renderContext.uniform1f(reflectionStrengthLoc, 1.0);
    }
    
    renderContext.uniform1i(refractionEnabledLoc, useRefraction);
    
    renderContext.drawElements(
        renderContext.TRIANGLES, 
        cubeIndexBuffer.numItems, 
        renderContext.UNSIGNED_SHORT, 
        0
    );
}

function renderSkybox() {
    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, cubeVertexBuffer);
    renderContext.vertexAttribPointer(attribPositionLoc, cubeVertexBuffer.itemSize, renderContext.FLOAT, false, 0, 0);

    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, cubeNormalBuffer);
    renderContext.vertexAttribPointer(attribNormalLoc, cubeNormalBuffer.itemSize, renderContext.FLOAT, false, 0, 0);

    renderContext.bindBuffer(renderContext.ARRAY_BUFFER, cubeTexCoordBuffer);
    renderContext.vertexAttribPointer(attribTexCoordLoc, cubeTexCoordBuffer.itemSize, renderContext.FLOAT, false, 0, 0);

    renderContext.bindBuffer(renderContext.ELEMENT_ARRAY_BUFFER, cubeIndexBuffer);

    applyUniforms([0, 0, 0]);
    renderContext.uniform1f(reflectionStrengthLoc, 0.0);
    
    // Front face (POSITIVE_Z)
    renderContext.activeTexture(renderContext.TEXTURE1);
    renderContext.bindTexture(renderContext.TEXTURE_2D, posZImg);
    renderContext.uniform1i(uniformTexture2DLoc, 1);
    saveTransform(transformStack, modelMatrix);

    modelMatrix = mat4.translate(modelMatrix, [0, 0, 99.5]);
    modelMatrix = mat4.rotate(modelMatrix, convertToRadians(180), [1, 0, 0]);
    modelMatrix = mat4.scale(modelMatrix, [200, 200, 0]);
    applyUniforms([0, 0, 0]);
  
    renderCubeFace(0, 6);
    modelMatrix = restoreTransform(transformStack);

    // Back face (NEGATIVE_Z)
    renderContext.activeTexture(renderContext.TEXTURE2);
    renderContext.bindTexture(renderContext.TEXTURE_2D, negZImg);
    renderContext.uniform1i(uniformTexture2DLoc, 2);
    saveTransform(transformStack, modelMatrix);

    modelMatrix = mat4.translate(modelMatrix, [0, 0, -99.5]);
    modelMatrix = mat4.rotate(modelMatrix, convertToRadians(180), [0, 0, 1]);
    modelMatrix = mat4.scale(modelMatrix, [200, 200, 0]);
    applyUniforms([0, 0, 0]);
    renderCubeFace(6, 6);
    modelMatrix = restoreTransform(transformStack);

    // Top face (POSITIVE_Y)
    renderContext.activeTexture(renderContext.TEXTURE3);
    renderContext.bindTexture(renderContext.TEXTURE_2D, posYImg);
    renderContext.uniform1i(uniformTexture2DLoc, 3);
    saveTransform(transformStack, modelMatrix);

    modelMatrix = mat4.translate(modelMatrix, [0, 99.5, 0]);
    modelMatrix = mat4.scale(modelMatrix, [200, 0, 200]);
    applyUniforms([0, 0, 0]);
    renderCubeFace(12, 6);
    modelMatrix = restoreTransform(transformStack);

    // Bottom face (NEGATIVE_Y)
    renderContext.activeTexture(renderContext.TEXTURE4);
    renderContext.bindTexture(renderContext.TEXTURE_2D, negYImg);
    renderContext.uniform1i(uniformTexture2DLoc, 4);
    saveTransform(transformStack, modelMatrix);

    modelMatrix = mat4.translate(modelMatrix, [0, -99.5, 0]);
    modelMatrix = mat4.rotate(modelMatrix, convertToRadians(180), [1, 0, 0]);
    modelMatrix = mat4.scale(modelMatrix, [200, 0, 200]);
    applyUniforms([0, 0, 0]);
    renderCubeFace(18, 6);
    modelMatrix = restoreTransform(transformStack);

    // Right face (POSITIVE_X)
    renderContext.activeTexture(renderContext.TEXTURE5);
    renderContext.bindTexture(renderContext.TEXTURE_2D, posXImg);
    renderContext.uniform1i(uniformTexture2DLoc, 5);
    saveTransform(transformStack, modelMatrix);

    modelMatrix = mat4.translate(modelMatrix, [99.5, 0, 0]);
    modelMatrix = mat4.rotate(modelMatrix, convertToRadians(90), [1, 0, 0]);
    modelMatrix = mat4.rotate(modelMatrix, convertToRadians(180), [0, 0, 1]);
    modelMatrix = mat4.scale(modelMatrix, [0, 200, 200]);
    applyUniforms([0, 0, 0]);
    renderCubeFace(24, 6);
    modelMatrix = restoreTransform(transformStack);

    // Left face (NEGATIVE_X)
    renderContext.activeTexture(renderContext.TEXTURE6);
    renderContext.bindTexture(renderContext.TEXTURE_2D, negXImg);
    renderContext.uniform1i(uniformTexture2DLoc, 6);
    saveTransform(transformStack, modelMatrix);

    modelMatrix = mat4.translate(modelMatrix, [-99.5, 0, 0]);
    modelMatrix = mat4.rotate(modelMatrix, convertToRadians(90), [1, 0, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0, 200, 200]);
    applyUniforms([0, 0, 0]);
    renderCubeFace(30, 6);
    modelMatrix = restoreTransform(transformStack);
}

// Helper to draw specific cube faces
function renderCubeFace(startIndex, triangleCount) {
    renderContext.drawElements(
        renderContext.TRIANGLES, 
        triangleCount, 
        renderContext.UNSIGNED_SHORT, 
        startIndex * Uint16Array.BYTES_PER_ELEMENT
    );
}

// Composite scene objects
function renderTable() {
    saveTransform(transformStack, modelMatrix);
    modelMatrix = mat4.scale(modelMatrix, [5.5, 0.4, 4.2]);
    const tableColor = [0, 0, 0];
    renderSphere(tableColor, 1, woodTextureObj, renderContext.TEXTURE7, 7);
    modelMatrix = restoreTransform(transformStack);

    saveTransform(transformStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [-1.7, -1.75, -1.2]);
    modelMatrix = mat4.scale(modelMatrix, [0.25, 3.5, 0.25]);
    renderCube(tableColor, 1, 0);
    modelMatrix = restoreTransform(transformStack);

    saveTransform(transformStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [1.7, -1.75, -1.2]);
    modelMatrix = mat4.scale(modelMatrix, [0.25, 3.5, 0.25]);
    renderCube(tableColor, 1, 0);
    modelMatrix = restoreTransform(transformStack);

    saveTransform(transformStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [-1.7, -1.75, 1.2]);
    modelMatrix = mat4.scale(modelMatrix, [0.25, 3.5, 0.25]);
    renderCube(tableColor, 1, 0);
    modelMatrix = restoreTransform(transformStack);

    saveTransform(transformStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [1.7, -1.75, 1.2]);
    modelMatrix = mat4.scale(modelMatrix, [0.25, 3.5, 0.25]);
    renderCube(tableColor, 1, 0);
    modelMatrix = restoreTransform(transformStack);
}

function renderGlobes() {
    saveTransform(transformStack, modelMatrix);
    const earthColor = [0, 0, 0];
    modelMatrix = mat4.translate(modelMatrix, [0.1, 0.41, 1.5]);
    modelMatrix = mat4.scale(modelMatrix, [0.75, 0.75, 0.75]);
    renderSphere(earthColor, 1, earthTextureObj, renderContext.TEXTURE8, 8);
    modelMatrix = restoreTransform(transformStack);

    saveTransform(transformStack, modelMatrix);
    const glassColor = [0, 0, 0.3];
    modelMatrix = mat4.translate(modelMatrix, [1.1, 0.47, 0.7]);
    modelMatrix = mat4.scale(modelMatrix, [0.4, 0.4, 0.4]);
    renderSphere(glassColor, 0);
    modelMatrix = restoreTransform(transformStack);
}

function renderGlassCube() {
    saveTransform(transformStack, modelMatrix);
    const glassColor = [0, 0, 0];
    modelMatrix = mat4.translate(modelMatrix, [-1.05, 0.53, 1]);
    modelMatrix = mat4.scale(modelMatrix, [0.5, 0.9, 0.4]);
    modelMatrix = mat4.rotate(modelMatrix, convertToRadians(-5), [0, 1, 0]);
    modelMatrix = mat4.scale(modelMatrix, [1, 1, 0.2])
    renderCube(glassColor, -1, 1);
    modelMatrix = restoreTransform(transformStack);
}

function renderFenceMesh() {
    saveTransform(transformStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [1.1, 0.52, 0.7]);
    modelMatrix = mat4.scale(modelMatrix, [0.6, 0.6, 0.6]);
    renderCube([0.1, 0.1, 0.1], 1, 0, renderContext.TEXTURE9, 9, fenceTextureObj, 1);
    modelMatrix = restoreTransform(transformStack);
}

function renderTeapot() {
    saveTransform(transformStack, modelMatrix);
    modelMatrix = mat4.translate(modelMatrix, [0.0, 0.8, -0.2]);
    modelMatrix = mat4.scale(modelMatrix, [0.08, 0.08, 0.08]);
    const teapotColor = [0, 0, 0];
    renderTeapotModel(teapotColor);
    modelMatrix = restoreTransform(transformStack);
}

// Main rendering function
function renderScene() {
    cameraAngle = 0.0;
    if (animationHandler) {
        window.cancelAnimationFrame(animationHandler);
    }
  
    animationFrame = function() {
        renderContext.viewport(0, 0, renderContext.viewportWidth, renderContext.viewportHeight);
        renderContext.clearColor(0.8, 0.8, 0.8, 1.0);
        renderContext.clear(renderContext.COLOR_BUFFER_BIT | renderContext.DEPTH_BUFFER_BIT);

        // Reset model matrix
        mat4.identity(modelMatrix);

        // Set up view matrix
        mat4.identity(viewMatrix);
        viewMatrix = mat4.lookAt(cameraPos, [0, 0, 0], [0, 1, 0], viewMatrix);

        // Update camera position for animation
        updateCameraPosition();
        cameraAngle += 0.35;

        // Set up projection matrix
        mat4.identity(projMatrix);
        mat4.perspective(60, 1.0, 0.01, 1000, projMatrix);

        // Render the scene components
        renderSkybox();

        // Apply global rotations
        modelMatrix = mat4.rotate(modelMatrix, convertToRadians(rotationY), [1, 0, 0]);
        modelMatrix = mat4.rotate(modelMatrix, convertToRadians(rotationZ), [0, 1, 0]);
        
        // Render objects
        specularMaterialColor = [1.0, 1.0, 1.0];
        renderTeapot();
        renderFenceMesh();
        specularMaterialColor = [1.0, 1.0, 1.0];
        renderGlobes();
        specularMaterialColor = [0.0, 0.0, 0.0];
        renderGlassCube();
        renderTable();
        
        if (isAnimationActive) {
            animationHandler = requestAnimationFrame(animationFrame);
        }
    }
    
    animationFrame();
}

// Mouse interaction handlers
function handleMouseDown(event) {
    document.addEventListener("mousemove", handleMouseMove, false);
    document.addEventListener("mouseup", handleMouseUp, false);
    document.addEventListener("mouseout", handleMouseOut, false);

    isDragging = true;

    if (
        event.layerX <= displayCanvas.width &&
        event.layerX >= 0 &&
        event.layerY <= displayCanvas.height &&
        event.layerY >= 0
    ) { 
        isAnimationActive = false;
        lastMouseX = event.clientX;
        lastMouseY = displayCanvas.height - event.clientY;
    }
}

function handleMouseMove(event) {
    // Make mouse interaction only within canvas
    if (
        event.layerX <= displayCanvas.width &&
        event.layerX >= 0 &&
        event.layerY <= displayCanvas.height &&
        event.layerY >= 0
    ) {
        const currentMouseX = event.clientX;
        const deltaX = currentMouseX - lastMouseX;
        rotationZ = rotationZ + deltaX / 5;
        lastMouseX = currentMouseX;

        const currentMouseY = displayCanvas.height - event.clientY;
        const deltaY = currentMouseY - lastMouseY;
        rotationY = rotationY - deltaY / 5;
        lastMouseY = currentMouseY;

        renderScene();
    }
}

function handleMouseUp(event) {
    document.removeEventListener("mousemove", handleMouseMove, false);
    document.removeEventListener("mouseup", handleMouseUp, false);
    document.removeEventListener("mouseout", handleMouseOut, false);
}

function handleMouseOut(event) {
    document.removeEventListener("mousemove", handleMouseMove, false);
    document.removeEventListener("mouseup", handleMouseUp, false);
    document.removeEventListener("mouseout", handleMouseOut, false);
}

function toggleAnimation() {
    isAnimationActive = !isAnimationActive;
    renderScene();
}

// Entry point from HTML
function initializeWebGL() {
    displayCanvas = document.getElementById("assgn3");
    document.addEventListener("mousedown", handleMouseDown, false);
    
    // Configure button controls
    const stopButton = document.getElementById('stopButton');
    stopButton.addEventListener('click', () => {
        isAnimationActive = false;
    });

    const startAnimationButton = document.getElementById('startAnimationButton');
    startAnimationButton.addEventListener('click', () => { 
        if (!isAnimationActive) {
            isAnimationActive = true;
            animationFrame();
        }
    });
    
    setupGL(displayCanvas);
    shaderProgram = setupShaderProgram(vertexShaderSource, fragmentShaderSource);

    renderContext.enable(renderContext.DEPTH_TEST);
    configureAttributes();

    // Get texture locations in shader
    uniformCubeMapLoc = renderContext.getUniformLocation(shaderProgram, "cubeMap");
    uniformTexture2DLoc = renderContext.getUniformLocation(shaderProgram, "imageTexture");

    // Initialize geometry and textures
    setupSphereBuffers();
    setupCubeBuffers();
    setupEnvironmentMap();
    
    posXImg = createTextureFromImage(posXFile);
    posYImg = createTextureFromImage(posYFile);
    posZImg = createTextureFromImage(posZFile);
    negXImg = createTextureFromImage(negXFile);
    negYImg = createTextureFromImage(negYFile);
    negZImg = createTextureFromImage(negZFile);

    woodTextureObj = createTextureFromImage(woodTexturePath);
    earthTextureObj = createTextureFromImage(earthTexturePath);
    fenceTextureObj = createTextureFromImage(fenceTexturePath);
    
    loadModelData();
}