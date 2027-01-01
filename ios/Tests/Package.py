"""Check the unsigned IPA before sending it to an iPhone signing tool."""
import io
import plistlib
import struct
import sys
import tarfile
import zipfile

root = "Payload/WatchPath.app/"
magic = {0xFEEDFACE, 0xFEEDFACF, 0xCAFEBABE, 0xCAFEBABF}


def arm64(header, kind):
    return struct.unpack("<II4xI", header) == (0xFEEDFACF, 0x0100000C, kind)


with zipfile.ZipFile(sys.argv[1]) as ipa:
    info = plistlib.loads(ipa.read(root + "Info.plist"))
    executable = root + info["CFBundleExecutable"]
    assert len(ipa.namelist()) == len(set(ipa.namelist())), "Duplicate IPA entry"
    assert arm64(ipa.read(executable)[:16], 2), "Expected an arm64 executable"
    for entry in ipa.infolist():
        if entry.is_dir() or entry.filename == executable:
            continue
        with ipa.open(entry) as resource:
            head = resource.read(4)
        if any(int.from_bytes(head, order) in magic for order in ("little", "big")):
            raise ValueError(f"Unexpected signable binary in app resources: {entry.filename}")
    kit = ipa.read(root + "Notices/objects.tar.gz")
    with tarfile.open(fileobj=io.BytesIO(kit), mode="r:gz") as archive:
        assert sorted(archive.getnames()) == ["Main.o", "Remux.o"]
        for member in archive.getmembers():
            assert member.isfile() and arm64(archive.extractfile(member).read(16), 1), member.name
    print("IPA contains one arm64 app executable and two archived relink objects.")
