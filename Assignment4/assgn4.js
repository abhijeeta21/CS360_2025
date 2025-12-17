var webglContext;
var canvasElement;
var transformStack = [];

var positionAttributeLocation;
var normalAttributeLocation;
var texCoordAttributeLocation;

var viewMatrixUniformLocation;
var modelMatrixUniformLocation;
var projectionMatrixUniformLocation;
var worldNormalMatrixUniformLocation;
var lightViewMatrixUniformLocation;

// For the teapot
var teapotVertexPositionBuffer;
var teapotVertexNormalBuffer;
var teapotVertexIndexBuffer;
var teapotVertexTextureBuffer;

// For cubes
var cubeVertexBuffer;
var cubeIndexBuffer;
var cubeNormalBuffer;
var cubeTextureBuffer;

// For spheres
var sphereVertexBuffer;
var sphereIndexBuffer;
var sphereNormalBuffer;
var sphereTextureBuffer;

var sphereVertices = [];
var sphereIndices = [];
var sphereNormals = [];
var sphereTexCoords = [];

//for depth texture
var shadowTexture;
var frameBufferObject;
var shadowTextureSize = 5000;
var depthTextureUniformLocation;
// For Phong shading
var lightPos = [1, 1.6, -0.7];
var ambientLightColor = [1, 1, 1];
var diffuseLightColor = [0.5, 0.5, 0.5];
var specularLightColor = [1.0, 1.0, 1.0];
// var color = [0.0,0.0,0.0];
var viewMatrix = mat4.create(); // view matrix
var modelMatrix = mat4.create(); // model matrix
var projMatrix = mat4.create(); //projection matrix
var worldNormalMatrix = mat3.create(); // model matrix in world space
var lightViewMatrix = mat4.create(); // light view matrix
var tempMatrix = mat4.create();
var cameraPosition = [0,0.6,1];
var defaultCameraPosition = [0,0.6,1];

var eyePositionUniformLocation;
var lightPositionUniformLocation;

// Animation - Rotation of Camera
var animationLoop;
var animationFrame;
var isRotating = false; // Variable to track if the animation is active

// Camera rotation speed
var rotationDegree = 0.0;
var inputJsonFile = "./teapot.json";
////////////////////////////////////////////////////////////////////
const shadowVertexShaderCode = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
in vec2 aTexCoords;

uniform mat4 uMMatrix;
uniform mat4 uPMatrix;
uniform mat4 uVMatrix;
void main() {
    gl_Position = uPMatrix * uVMatrix * uMMatrix * vec4(aPosition, 1.0);
}`;
const shadowFragShaderCode = `#version 300 es
precision highp float;
uniform vec3 objColor;
out vec4 fragColor;
void main() {
    fragColor = vec4(objColor,1.0);
}`;
// For Phong shading, Reflection Mapping, 3D Texture Mapping
const renderVertexShaderCode = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
in vec2 aTexCoords;

uniform mat4 uMMatrix;
uniform mat4 uPMatrix;
uniform mat4 uVMatrix;

uniform mat4 uLVMatrix;
out vec3 v_worldPosition;
out vec3 v_worldNormal;
out mat4 vMat;
out vec3 normalEyeSpace;
out vec3 normal;

out vec3 vPosEyeSpace;

out vec2 fragTexCoord;
out vec4 shadowTexCoord;
void main() {
    const mat4 textureTransformMat = 
    mat4(0.5, 0.0, 0.0, 0.0,
         0.0, 0.5, 0.0, 0.0,
         0.0, 0.0, 0.5, 0.0,
         0.5, 0.5, 0.5, 1.0);
    mat4 lightProjectionMat = textureTransformMat * uLVMatrix * uMMatrix;
    shadowTexCoord = lightProjectionMat * vec4(aPosition, 1.0);
    mat4 projectionModelView = uPMatrix * uVMatrix * uMMatrix;
    gl_Position =  projectionModelView * vec4(aPosition, 1.0);

    v_worldPosition = mat3(uMMatrix) * aPosition;

    gl_PointSize = 1.0;
    vPosEyeSpace = (uVMatrix * uMMatrix * vec4(aPosition, 1.0)).xyz;

    normalEyeSpace = normalize(mat3(uVMatrix * uMMatrix) * aNormal);
    normal =aNormal;
    vMat = uVMatrix;

    fragTexCoord = aTexCoords;
}`;

const renderFragShaderCode = `#version 300 es
precision mediump float;

uniform samplerCube cubeMap;

in vec3 v_worldPosition;
in vec3 v_worldNormal;
in vec3 normalEyeSpace;
in vec3 normal;
in vec2 fragTexCoord;
in vec4 shadowTexCoord;
in mat4 vMat;
uniform mat3 uWNMatrix;
in vec3 vPosEyeSpace;
uniform vec3 eyePos;
uniform vec3 uLightPosition;
uniform vec3 uAmbientColor;
uniform vec3 objColor;
uniform vec3 uSpecularColor;


uniform sampler2D imageTexture;


out vec4 fragColor;

void main() {
    //shadow calculation
    vec3 projectedTexCoords = shadowTexCoord.xyz / shadowTexCoord.w;
    float currentDepth = projectedTexCoords.z;

    float closestDepth = texture(imageTexture, projectedTexCoords.xy).r;
    float sF1 = currentDepth - 0.01 > closestDepth ? -0.1 : 0.8;
    float sF2 = currentDepth - 0.01 > closestDepth ? 0.3 : 1.0;
    // Phong Shading
    vec3 normal = normalize(uWNMatrix * normal);
    vec3 L = normalize(vec3(vMat*vec4(uLightPosition, 1)) - vPosEyeSpace);
    vec3 R= normalize(-reflect(L, normal));
    vec3 V = normalize(-vPosEyeSpace);
    vec3 diffuse = max(0.0, dot(L, normal))*objColor;
    vec3 specular = uSpecularColor * pow(max(0.0, dot(R, V)), 20.0);
    vec3 ambient = 0.3 * objColor;

    vec3 color = sF1*diffuse + sF2*specular + ambient;

     fragColor = vec4(color, 1.0);

    // float diffuse = max(dot(normalEyeSpace, L), 0.0);
    // float specular = pow(max(dot(reflectionVector, V), 0.0), 24.0);
    // float ambient = 0.15;
    // vec3 fColor = uAmbientColor * ambient + objColor * diffuse + uSpecularColor * specular;
    
    // // look up texture color
    // vec4 textureColor =  texture(imageTexture, fragTexCoord); 
    // textureColor += vec4(fColor, 1.0);
    // vec4 refColor =vec4(fColor, 1.0);

    // // Blending texture mapping and reflection mapping
    // fragColor = refColor;
   
}`;
//////////////////////////////////////////////////////////////
function vertexShaderSetup(vertexShaderCode) {
    shaderInstance = webglContext.createShader(webglContext.VERTEX_SHADER);
    webglContext.shaderSource(shaderInstance, vertexShaderCode);
    webglContext.compileShader(shaderInstance);
    // Error check whether the shader is compiled correctly
    if (!webglContext.getShaderParameter(shaderInstance, webglContext.COMPILE_STATUS)) {
        alert(webglContext.getShaderInfoLog(shaderInstance));
        return null;
    }
    return shaderInstance;
}

function fragmentShaderSetup(fragShaderCode) {
    shaderInstance = webglContext.createShader(webglContext.FRAGMENT_SHADER);
    webglContext.shaderSource(shaderInstance, fragShaderCode);
    webglContext.compileShader(shaderInstance);
    // Error check whether the shader is compiled correctly
    if (!webglContext.getShaderParameter(shaderInstance, webglContext.COMPILE_STATUS)) {
        alert(webglContext.getShaderInfoLog(shaderInstance));
        return null;
    }
    return shaderInstance;
}
function initShaders(vertexShaderCode, fragShaderCode) {
    programInstance = webglContext.createProgram();

    var vertexShaderInstance = vertexShaderSetup(vertexShaderCode);
    var fragmentShaderInstance = fragmentShaderSetup(fragShaderCode);

    // attach the shaders
    webglContext.attachShader(programInstance, vertexShaderInstance);
    webglContext.attachShader(programInstance, fragmentShaderInstance);
    //link the shader program
    webglContext.linkProgram(programInstance);

    // check for compilation and linking status
    if (!webglContext.getProgramParameter(programInstance, webglContext.LINK_STATUS)) {
        console.log(webglContext.getShaderInfoLog(vertexShaderInstance));
        console.log(webglContext.getShaderInfoLog(fragmentShaderInstance));
    }

    //finally use the program.
    webglContext.useProgram(programInstance);

    return programInstance;
}
function initGL(canvasElement) {
    try {
        webglContext = canvasElement.getContext("webgl2"); // the graphics webgl2 context
        webglContext.viewportWidth = canvasElement.width; // the width of the canvas
        webglContext.viewportHeight = canvasElement.height; // the height
    } catch (e) { }
    if (!webglContext) {
        alert("WebGL initialization failed");
    }
}

function degToRad(degrees) {
    return (degrees * Math.PI) / 180;
}

function pushMatrix(stack, m) {
    //necessary because javascript only does shallow push
    var matrixCopy = mat4.create(m);
    stack.push(matrixCopy);
}

function popMatrix(stack) {
    if (stack.length > 0) return stack.pop();
    else console.log("stack has no matrix to pop!");
}
function topMatrix(stack) {
    if (stack.length > 0) return mat4.create(stack[stack.length - 1]);
    else console.log("stack has no matrix to see!");
}


function passAttributes(objectColor) {
    webglContext.uniformMatrix4fv(modelMatrixUniformLocation, false, modelMatrix);
    webglContext.uniformMatrix4fv(viewMatrixUniformLocation, false, viewMatrix);
    webglContext.uniformMatrix4fv(projectionMatrixUniformLocation, false, projMatrix);
    webglContext.uniformMatrix4fv(lightViewMatrixUniformLocation, false, lightViewMatrix);
    
    mat4.multiply(viewMatrix, modelMatrix, tempMatrix);
    mat4.toInverseMat3(tempMatrix, worldNormalMatrix);
    mat3.transpose(worldNormalMatrix, worldNormalMatrix);
    webglContext.uniformMatrix3fv(worldNormalMatrixUniformLocation, false, worldNormalMatrix);

    webglContext.uniform3fv(eyePositionUniformLocation, cameraPosition);
    webglContext.uniform3fv(lightPositionUniformLocation, lightPos);

    webglContext.uniform3fv(ambientColorUniformLocation, new Float32Array(objectColor));
    webglContext.uniform3fv(diffuseColorUniformLocation, new Float32Array(objectColor));
    webglContext.uniform3fv(specularColorUniformLocation, new Float32Array(specularLightColor));
}

function setAttributes() {
    //get locations of attributes declared in the vertex shader
    positionAttributeLocation = webglContext.getAttribLocation(programInstance, "aPosition");
    normalAttributeLocation = webglContext.getAttribLocation(programInstance, "aNormal");
    texCoordAttributeLocation = webglContext.getAttribLocation(programInstance, "aTexCoords");

    modelMatrixUniformLocation = webglContext.getUniformLocation(programInstance, "uMMatrix");
    projectionMatrixUniformLocation = webglContext.getUniformLocation(programInstance, "uPMatrix");
    viewMatrixUniformLocation = webglContext.getUniformLocation(programInstance, "uVMatrix");
    worldNormalMatrixUniformLocation = webglContext.getUniformLocation(programInstance, "uWNMatrix");
    lightViewMatrixUniformLocation = webglContext.getUniformLocation(programInstance, "uLVMatrix");

    eyePositionUniformLocation = webglContext.getUniformLocation(programInstance, "eyePos");
    lightPositionUniformLocation = webglContext.getUniformLocation(programInstance, 'uLightPosition');
    ambientColorUniformLocation = webglContext.getUniformLocation(programInstance, 'uAmbientColor');
    diffuseColorUniformLocation = webglContext.getUniformLocation(programInstance, 'objColor');
    specularColorUniformLocation = webglContext.getUniformLocation(programInstance, 'uSpecularColor');

    depthTextureUniformLocation = webglContext.getUniformLocation(programInstance, "imageTexture")
    //enable the attribute arrays
    webglContext.enableVertexAttribArray(positionAttributeLocation);
    webglContext.enableVertexAttribArray(normalAttributeLocation);
    webglContext.enableVertexAttribArray(texCoordAttributeLocation);
}
function updateCamera() {
    // Calculate the new camera position (for rotation around the room)
    const cosTheta = Math.cos(degToRad(rotationDegree));
    const sinTheta = Math.sin(degToRad(rotationDegree));

    cameraPosition[0] = defaultCameraPosition[0] * cosTheta - defaultCameraPosition[2] * sinTheta;
    cameraPosition[2] = defaultCameraPosition[0] * sinTheta + defaultCameraPosition[2] * cosTheta;

    // Recalculate the view matrix
    viewMatrix=mat4.lookAt(cameraPosition, [0, 0, 0], [0, 1, 0], viewMatrix);
}

//
function initDepthFBO() {
    shadowTexture = webglContext.createTexture();
    webglContext.bindTexture(webglContext.TEXTURE_2D, shadowTexture);
    webglContext.texImage2D(
        webglContext.TEXTURE_2D,
        0,
        webglContext.DEPTH_COMPONENT24,
        shadowTextureSize,
        shadowTextureSize,
        0,
        webglContext.DEPTH_COMPONENT,
        webglContext.UNSIGNED_INT,
        null
    );
    webglContext.texParameteri(webglContext.TEXTURE_2D, webglContext.TEXTURE_MIN_FILTER, webglContext.NEAREST);
    webglContext.texParameteri(webglContext.TEXTURE_2D, webglContext.TEXTURE_MAG_FILTER, webglContext.NEAREST);
    webglContext.texParameteri(webglContext.TEXTURE_2D, webglContext.TEXTURE_WRAP_S, webglContext.CLAMP_TO_EDGE);
    webglContext.texParameteri(webglContext.TEXTURE_2D, webglContext.TEXTURE_WRAP_T, webglContext.CLAMP_TO_EDGE);

    frameBufferObject = webglContext.createFramebuffer();
    webglContext.bindFramebuffer(webglContext.FRAMEBUFFER, frameBufferObject);
    frameBufferObject.width = shadowTextureSize;
    frameBufferObject.height = shadowTextureSize;
    webglContext.framebufferTexture2D(
        webglContext.FRAMEBUFFER,
        webglContext.DEPTH_ATTACHMENT,
        webglContext.TEXTURE_2D,
        shadowTexture,
        0
    );
    var framebufferStatus = webglContext.checkFramebufferStatus(webglContext.FRAMEBUFFER);
    if (framebufferStatus != webglContext.FRAMEBUFFER_COMPLETE) {
        console.error("GL_FRAMEBUFFER_COMPLETE failed, CANNOT use FBO");
    }
}
// Loading Teapot Object - Meshes
function initObject() {
    // XMLHttpRequest objects are used to interact with servers
    // It can be used to retrieve any type of data, not just XML.
    var httpRequest = new XMLHttpRequest();
    httpRequest.open("GET", inputJsonFile);
    // MIME: Multipurpose Internet Mail Extensions
    // It lets users exchange different kinds of data files
    httpRequest.overrideMimeType("application/json");
    httpRequest.onreadystatechange = function () {
        //httpRequest.readyState == 4 means operation is done
        if (httpRequest.readyState == 4) {
            processObject(JSON.parse(httpRequest.responseText));
        }
    };
    httpRequest.send();
}
function processObject(objectData) {
    teapotVertexPositionBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, teapotVertexPositionBuffer);
    webglContext.bufferData(
        webglContext.ARRAY_BUFFER,
        new Float32Array(objectData.vertexPositions),
        webglContext.STATIC_DRAW
    );
    teapotVertexPositionBuffer.itemSize = 3;
    teapotVertexPositionBuffer.numItems = objectData.vertexPositions.length / 3;

    teapotVertexNormalBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, teapotVertexNormalBuffer);
    webglContext.bufferData(
        webglContext.ARRAY_BUFFER,
        new Float32Array(objectData.vertexNormals),
        webglContext.STATIC_DRAW
    );
    teapotVertexNormalBuffer.itemSize = 3;
    teapotVertexNormalBuffer.numItems = objectData.vertexNormals.length / 3;

    teapotVertexTextureBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, teapotVertexTextureBuffer);
    webglContext.bufferData(
        webglContext.ARRAY_BUFFER,
        new Float32Array(objectData.vertexTextureCoords),
        webglContext.STATIC_DRAW
    );
    teapotVertexTextureBuffer.itemSize = 2;
    teapotVertexTextureBuffer.numItems = objectData.vertexTextureCoords.length / 2;

    teapotVertexIndexBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ELEMENT_ARRAY_BUFFER, teapotVertexIndexBuffer);
    webglContext.bufferData(
        webglContext.ELEMENT_ARRAY_BUFFER,
        new Uint32Array(objectData.indices),
        webglContext.STATIC_DRAW
    );
    teapotVertexIndexBuffer.itemSize = 1;
    teapotVertexIndexBuffer.numItems = objectData.indices.length;

    drawScene();
}
function drawObject(objectColor) {
    if (!teapotVertexPositionBuffer || !teapotVertexNormalBuffer || !teapotVertexIndexBuffer) return;
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, teapotVertexPositionBuffer);
    webglContext.vertexAttribPointer(
        positionAttributeLocation,
        teapotVertexPositionBuffer.itemSize,
        webglContext.FLOAT,
        false,
        0,
        0
    );

    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, teapotVertexNormalBuffer);
    webglContext.vertexAttribPointer(
        normalAttributeLocation,
        teapotVertexNormalBuffer.itemSize,
        webglContext.FLOAT,
        false,
        0,
        0
    );

    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, teapotVertexTextureBuffer);
    webglContext.vertexAttribPointer(
        texCoordAttributeLocation,
        teapotVertexTextureBuffer.itemSize,
        webglContext.FLOAT,
        false,
        0,
        0
    );

    webglContext.bindBuffer(webglContext.ELEMENT_ARRAY_BUFFER, teapotVertexIndexBuffer);

    passAttributes(objectColor);

    webglContext.drawElements(
        webglContext.TRIANGLES,
        teapotVertexIndexBuffer.numItems,
        webglContext.UNSIGNED_INT,
        0
    );
}

// Draw Spheres
// Sphere initialization function
function initSphere(slicesCount, stacksCount, sphereRadius) {
    for (var i = 0; i <= slicesCount; i++) {
        var angle = (i * Math.PI) / slicesCount;
        var comp1 = Math.sin(angle);
        var comp2 = Math.cos(angle);

        for (var j = 0; j <= stacksCount; j++) {
            var phi = (j * 2 * Math.PI) / stacksCount;
            var comp3 = Math.sin(phi);
            var comp4 = Math.cos(phi);

            var xcood = comp4 * comp1;
            var ycoord = comp2;
            var zcoord = comp3 * comp1;
            var utex = 1 - j / stacksCount;
            var vtex = 1 - i / slicesCount;

            sphereVertices.push(sphereRadius * xcood, sphereRadius * ycoord, sphereRadius * zcoord);
            sphereNormals.push(xcood, ycoord, zcoord);
            sphereTexCoords.push(utex, vtex);
        }
    }

    // now compute the indices here
    for (var i = 0; i < slicesCount; i++) {
        for (var j = 0; j < stacksCount; j++) {
            var id1 = i * (stacksCount + 1) + j;
            var id2 = id1 + stacksCount + 1;

            sphereIndices.push(id1, id2, id1 + 1);
            sphereIndices.push(id2, id2 + 1, id1 + 1);
        }
    }
}

function initSphereBuffer() {
    var slicesCount = 50;
    var stacksCount = 50;
    var sphereRadius = 1;

    initSphere(slicesCount, stacksCount, sphereRadius);

    // buffer for vertices
    sphereVertexBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, sphereVertexBuffer);
    webglContext.bufferData(webglContext.ARRAY_BUFFER, new Float32Array(sphereVertices), webglContext.STATIC_DRAW);
    sphereVertexBuffer.itemSize = 3;
    sphereVertexBuffer.numItems = sphereVertices.length / 3;

    // buffer for indices
    sphereIndexBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ELEMENT_ARRAY_BUFFER, sphereIndexBuffer);
    webglContext.bufferData(
        webglContext.ELEMENT_ARRAY_BUFFER,
        new Uint32Array(sphereIndices),
        webglContext.STATIC_DRAW
    );
    sphereIndexBuffer.itemsize = 1;
    sphereIndexBuffer.numItems = sphereIndices.length;

    // buffer for normals
    sphereNormalBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, sphereNormalBuffer);
    webglContext.bufferData(webglContext.ARRAY_BUFFER, new Float32Array(sphereNormals), webglContext.STATIC_DRAW);
    sphereNormalBuffer.itemSize = 3;
    sphereNormalBuffer.numItems = sphereNormals.length / 3;

    // buffer for texture coordinates
    sphereTextureBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, sphereTextureBuffer);
    webglContext.bufferData(webglContext.ARRAY_BUFFER, new Float32Array(sphereTexCoords), webglContext.STATIC_DRAW);
    sphereTextureBuffer.itemSize = 2;
    sphereTextureBuffer.numItems = sphereTexCoords.length / 2;
}

function drawSphere(objectColor, tex, textureFile, textureUnit = webglContext.TEXTURE1, number = 1) {
    // bind the vertex buffer
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, sphereVertexBuffer);
    webglContext.vertexAttribPointer(positionAttributeLocation, sphereVertexBuffer.itemSize, webglContext.FLOAT, false, 0, 0);

    // bind the normal buffer
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, sphereNormalBuffer);
    webglContext.vertexAttribPointer(normalAttributeLocation, sphereNormalBuffer.itemSize, webglContext.FLOAT, false, 0, 0);

    // bind the texture buffer
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, sphereTextureBuffer);
    webglContext.vertexAttribPointer(texCoordAttributeLocation, sphereTextureBuffer.itemSize, webglContext.FLOAT, false, 0, 0);

    // bind the index buffer
    webglContext.bindBuffer(webglContext.ELEMENT_ARRAY_BUFFER, sphereIndexBuffer);

    passAttributes(objectColor);

    // for texture binding
    // webglContext.activeTexture(webglContext.TEXTURE0);
    // webglContext.bindTexture(webglContext.TEXTURE_2D, shadowTexture);
    // webglContext.uniform1i(u3DTextureLocation, 0); 


    // draw the sphere
    webglContext.drawElements(webglContext.TRIANGLES, sphereIndexBuffer.numItems, webglContext.UNSIGNED_INT, 0);
}

// Draw Cubes
function initCubeBuffer() {
    var cubeVertices = [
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
    cubeVertexBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, cubeVertexBuffer);
    webglContext.bufferData(webglContext.ARRAY_BUFFER, new Float32Array(cubeVertices), webglContext.STATIC_DRAW);
    cubeVertexBuffer.itemSize = 3;
    cubeVertexBuffer.numItems = cubeVertices.length / 3;

    var cubeNormalData = [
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
    cubeNormalBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, cubeNormalBuffer);
    webglContext.bufferData(webglContext.ARRAY_BUFFER, new Float32Array(cubeNormalData), webglContext.STATIC_DRAW);
    cubeNormalBuffer.itemSize = 3;
    cubeNormalBuffer.numItems = cubeNormalData.length / 3;

    var cubeTexCoordData = [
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
    cubeTextureBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, cubeTextureBuffer);
    webglContext.bufferData(webglContext.ARRAY_BUFFER, new Float32Array(cubeTexCoordData), webglContext.STATIC_DRAW);
    cubeTextureBuffer.itemSize = 2;
    cubeTextureBuffer.numItems = cubeTexCoordData.length / 2;

    var cubeIndexData = [
        0, 1, 2, 0, 2, 3, // Front face
        4, 5, 6, 4, 6, 7, // Back face
        8, 9, 10, 8, 10, 11, // Top face
        12, 13, 14, 12, 14, 15, // Bottom face
        16, 17, 18, 16, 18, 19, // Right face
        20, 21, 22, 20, 22, 23, // Left face
    ];
    cubeIndexBuffer = webglContext.createBuffer();
    webglContext.bindBuffer(webglContext.ELEMENT_ARRAY_BUFFER, cubeIndexBuffer);
    webglContext.bufferData(
        webglContext.ELEMENT_ARRAY_BUFFER,
        new Uint16Array(cubeIndexData),
        webglContext.STATIC_DRAW
    );
    cubeIndexBuffer.itemSize = 1;
    cubeIndexBuffer.numItems = cubeIndexData.length;
}

function drawCube(objectColor) {
    // bind the vertex buffer
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, cubeVertexBuffer);
    webglContext.vertexAttribPointer(positionAttributeLocation, cubeVertexBuffer.itemSize, webglContext.FLOAT, false, 0, 0);

    // bind the normal buffer
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, cubeNormalBuffer);
    webglContext.vertexAttribPointer(normalAttributeLocation, cubeNormalBuffer.itemSize, webglContext.FLOAT, false, 0, 0);

    // bind the texture buffer
    webglContext.bindBuffer(webglContext.ARRAY_BUFFER, cubeTextureBuffer);
    webglContext.vertexAttribPointer(texCoordAttributeLocation, cubeTextureBuffer.itemSize, webglContext.FLOAT, false, 0, 0);

    // bind the index buffer
    webglContext.bindBuffer(webglContext.ELEMENT_ARRAY_BUFFER, cubeIndexBuffer);

    passAttributes(objectColor);

    // webglContext.activeTexture(webglContext.TEXTURE0); // set texture unit 1 to use
    // webglContext.bindTexture(webglContext.TEXTURE_2D, shadowTexture);

    // draw the cube
    webglContext.drawElements(webglContext.TRIANGLES, cubeIndexBuffer.numItems, webglContext.UNSIGNED_SHORT, 0);
}
function drawBall() {
    modelMatrix = mat4.translate(modelMatrix, [0.1, 0.1, 0.2]);
    modelMatrix = mat4.scale(modelMatrix, [0.1, 0.1, 0.1]);
    objectColor = [0.0, 0.5, 0.75];
    drawSphere(objectColor);
}
function drawPlate(){
    modelMatrix = mat4.translate(modelMatrix, [-0.05, 0.0, 0.0]);
    modelMatrix = mat4.scale(modelMatrix, [0.9, 0.01, 1.1]);
    objectColor = [0.4, 0.4, 0.4];
    drawCube(objectColor);
}
function drawTeapot() {
    modelMatrix = mat4.translate(modelMatrix, [-0.15, 0.15, -0.15]);
    modelMatrix = mat4.rotate(modelMatrix, degToRad(-90), [0, 1, 0]);
    modelMatrix = mat4.scale(modelMatrix, [0.05/3, 0.05/3, 0.05/3]);
    objectColor = [0.15, 0.75, 0.5];
    drawObject(objectColor);
}
function drawactualScene() {
    pushMatrix(transformStack, modelMatrix);
    drawBall();
    modelMatrix = popMatrix(transformStack);
    pushMatrix(transformStack, modelMatrix);
    // modelMatrix = topMatrix(transformStack);
    drawPlate();
    modelMatrix = popMatrix(transformStack);
    // modelMatrix = topMatrix(transformStack);
    pushMatrix(transformStack, modelMatrix);
    drawTeapot();
    modelMatrix = popMatrix(transformStack);

}
function drawShadowScene() {
    mat4.identity(modelMatrix);
    mat4.identity(viewMatrix);
    viewMatrix = mat4.lookAt(lightPos, [0, 0, 0], [0, 1, 0], viewMatrix);

    webglContext.viewport(0, 0, shadowTextureSize, shadowTextureSize);
    webglContext.clearColor(0.8, 0.8, 0.8, 1.0);
    webglContext.clear(webglContext.COLOR_BUFFER_BIT | webglContext.DEPTH_BUFFER_BIT);

    //set up the model matrix
    mat4.identity(modelMatrix);
    // updateCamera();
    // rotationDegree += 0.35;

    mat4.perspective(45, 1.0, 1, 3, projMatrix);
    //set up projection matrix
    // mat4.perspective(60, 1.0, 0.01, 1000, projMatrix);
    mat4.multiply(projMatrix, viewMatrix, lightViewMatrix);
    // modelMatrix = mat4.scale(modelMatrix, [2, 2, 2]);
    drawactualScene();

}
function drawRenderScene() {
    webglContext.viewport(0, 0, webglContext.viewportWidth, webglContext.viewportHeight);
    webglContext.clearColor(0.0, 0.0, 0.0, 1.0);
    webglContext.clear(webglContext.COLOR_BUFFER_BIT | webglContext.DEPTH_BUFFER_BIT);

    //set up the model matrix
    mat4.identity(modelMatrix);

    // set up the view matrix, multiply into the modelview matrix
    mat4.identity(viewMatrix);
    viewMatrix = mat4.lookAt(cameraPosition, [0, 0, 0], [0, 1, 0], viewMatrix);

    if (isRotating) {
        rotationDegree += 0.35;
        updateCamera();
    }
    //set up projection matrix
    mat4.identity(projMatrix);
    // mat4.perspective(60, 1.0, 0.01, 1000, projMatrix);
        mat4.perspective(45, 1.0, 0.2, 20, projMatrix);

    // webglContext.activeTexture(webglContext.TEXTURE0);
    // 	webglContext.bindTexture(webglContext.TEXTURE_2D, shadowTexture);
    // 	webglContext.uniform1i(depthTextureUniformLocation, 0);
        // modelMatrix = mat4.scale(modelMatrix, [2, 2, 2]);

    drawactualScene();
}
function drawScene() {
    // rotationDegree = 0.0;
    if (animationFrame) {
        window.cancelAnimationFrame(animationFrame);
    }

    webglContext.bindFramebuffer(webglContext.FRAMEBUFFER, frameBufferObject);
    programInstance = shadowPassShaderProgram;
    webglContext.useProgram(programInstance);
    setAttributes();
    drawShadowScene();
  
    animationLoop = function () {
        webglContext.bindFramebuffer(webglContext.FRAMEBUFFER, null);
        programInstance = renderPassShaderProgram;
        webglContext.useProgram(programInstance);
        setAttributes();
        drawRenderScene();
        animationFrame = window.requestAnimationFrame(animationLoop);
     
    }

    animationLoop();
}


// Movement of the objects
function onMouseDown(event) {
    document.addEventListener("mousemove", onMouseMove, false);
    document.addEventListener("mouseup", onMouseUp, false);
    document.addEventListener("mouseout", onMouseOut, false);

    mouseMoved = true;

    if (
        event.layerX <= canvasElement.width &&
        event.layerX >= 0 &&
        event.layerY <= canvasElement.height &&
        event.layerY >= 0
    ) {
        isRotating = false;
        prevMouseX = event.clientX;
        prevMouseY = canvasElement.height - event.clientY;
    }
}

function onMouseMove(event) {
    // make mouse interaction only within canvas
    if (
        event.layerX <= canvasElement.width &&
        event.layerX >= 0 &&
        event.layerY <= canvasElement.height &&
        event.layerY >= 0
    ) {
        var mouseX = event.clientX;
        var diffX = mouseX - prevMouseX;
        zAngle = zAngle + diffX / 5;
        prevMouseX = mouseX;

        var mouseY = canvasElement.height - event.clientY;
        var diffY = mouseY - prevMouseY;
        yAngle = yAngle - diffY / 5;
        prevMouseY = mouseY;

        drawScene();
    }
}
function webGLStart() {
    canvasElement = document.getElementById("assgn4");
    // document.addEventListener("mousedown", onMouseDown, false);
    // Access the start animation button by its ID
    // Set event listeners
    document.getElementById('lightSlider').addEventListener('input', (e) => {
        lightPos[2] = parseFloat(e.target.value);
        drawScene();
    });
    //by default make the checkbox unchecked
    document.getElementById('animateCheckbox').checked = false;
    document.getElementById('animateCheckbox').addEventListener('change', (e) => {
        isRotating = e.target.checked;
    });

    initGL(canvasElement);
    shadowPassShaderProgram = initShaders(shadowVertexShaderCode, shadowFragShaderCode);
    renderPassShaderProgram = initShaders(renderVertexShaderCode, renderFragShaderCode);
    webglContext.enable(webglContext.DEPTH_TEST);
    setAttributes();


    //initialize buffers for the teapot
    initDepthFBO();
    initSphereBuffer();
    initCubeBuffer();
    initObject();
    drawScene();
}