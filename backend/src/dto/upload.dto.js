export function toUploadResponse(uploadResult) {
  const {
    IpfsHash: cid,
    PinSize: size,
    Name: name,
    MimeType: mimetype,
  } = uploadResult;
  const url = process.env.PINATA_GATEWAY_URL + "/ipfs/" + cid;
  return {
    cid,
    url,
    name,
    size,
    mimetype,
  };
}
