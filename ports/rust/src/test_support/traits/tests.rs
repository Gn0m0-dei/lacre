use super::{NotClone, NotCopy, NotDebug, NotPartialEq, Probe};

#[test]
fn the_probes_see_every_trait_of_a_type_that_has_them() {
    for (name, implemented) in [
        ("Clone", Probe::<u8>::CLONE),
        ("Copy", Probe::<u8>::COPY),
        ("PartialEq", Probe::<u8>::PARTIAL_EQ),
        ("Debug", Probe::<u8>::DEBUG),
    ] {
        assert!(implemented, "u8 does not implement {name}");
    }
}

#[test]
fn the_probes_see_no_trait_of_a_type_that_lacks_them() {
    for (name, implemented) in [
        ("Clone", Probe::<Box<dyn Fn()>>::CLONE),
        ("Copy", Probe::<Box<dyn Fn()>>::COPY),
        ("PartialEq", Probe::<Box<dyn Fn()>>::PARTIAL_EQ),
        ("Debug", Probe::<Box<dyn Fn()>>::DEBUG),
    ] {
        assert!(!implemented, "Box<dyn Fn()> implements {name}");
    }
}
