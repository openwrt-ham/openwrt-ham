# Building

```
ham_feed=$(pwd)/ham

cd sdk
cp feeds.conf.default feeds.conf
printf '%s\n' "src-link ham $ham_feed" >> feeds.conf

./scripts/feeds update -a
./scripts/feeds install -p ham -a

make menuconfig # disable "build all packages"
make package/feeds/ham/svxlink/compile V=sc NO_DEPS=1
```
